import { Router } from "express";
import {
  DEFAULT_MODEL_ID,
  DEFAULT_OPENROUTER_MODEL,
  FIRST_TOKEN_TIMEOUT_MS,
  GROQ_QWEN_MODEL,
  MAX_EXTRACTED_DOC_CHARS,
  MAX_GROQ_DOC_CHARS,
  MAX_HISTORY_MESSAGES,
  SSE_KEEPALIVE_INTERVAL_MS,
  SYSTEM_PROMPT,
  VISION_FIRST_TOKEN_TIMEOUT_MS,
} from "../config/models.js";
import { manageConversationContext } from "../services/contextManager.js";
import { runDeepResearch } from "../services/deepResearch.js";
import {
  mergeConsecutiveSameRoleMessages,
  sanitizeNickname,
  sliceDocumentSmartly,
} from "../services/docSlicer.js";
import { formatIstDateTime } from "../services/languageMirror.js";
import { buildPersonalizationContext } from "../services/memoryPrompt.js";
import { orchestrateRequest } from "../services/orchestrator.js";
import {
  buildAttemptSequence,
  classifyError,
  getClientForProvider,
  getGroqClient,
} from "../services/providers.js";
import {
  buildReplySystemPrompt,
  createThinkBlockStripper,
} from "../services/replyEngine.js";
import { resolveConversationStyle } from "../services/styleManager.js";
import {
  formatSourcesForPrompt,
  runWebSearch,
} from "../services/webSearch.js";
import {
  REFUSAL_CHECK_MAX_LEN_DOC,
  REFUSAL_CHECK_MAX_LEN_NORMAL,
  getModelFamily,
  isGptOssModel,
  isRefusalPrefix,
  isRefusalResponse,
  normalizeApostrophes,
  stripRefusalsFromHistory,
} from "../services/refusalGuard.js";

const router = Router();

function buildFallbackTitle(rawPrompt) {
  const cleaned = String(rawPrompt || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "New Chat";
  const words = cleaned.split(" ").slice(0, 5).join(" ");
  return words.length > 44 ? `${words.slice(0, 44).trimEnd()}…` : words;
}

function sanitizeAiTitle(rawTitle, fallback) {
  const cleaned = String(rawTitle || "")
    .replace(/<tool_call\b[^>]*>[\s\S]*?<\/tool_call>/gi, "")
    .replace(/[*_`#"']/g, "")
    .replace(/[.!?:;]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || cleaned.length < 2) return fallback;
  const words = cleaned.split(" ").slice(0, 5).join(" ");
  return words.length > 48 ? words.slice(0, 48).trimEnd() : words;
}

// Fast 3-5 word AI auto-title generator with graceful fallback
router.post("/chat/title", async (req, res) => {
  const { prompt, reply } = req.body ?? {};
  const cleanPrompt = typeof prompt === "string" ? prompt.trim().slice(0, 400) : "";
  const cleanReply = typeof reply === "string" ? reply.trim().slice(0, 400) : "";
  const fallbackTitle = buildFallbackTitle(cleanPrompt);

  if (!cleanPrompt) {
    return res.json({ title: "New Chat", source: "fallback" });
  }

  const groq = getGroqClient();
  const openrouter = getClientForProvider("openrouter");
  const client = groq || openrouter;
  const modelId = groq ? GROQ_QWEN_MODEL.slice("groq:".length) : DEFAULT_OPENROUTER_MODEL;

  if (!client) {
    return res.json({ title: fallbackTitle, source: "fallback" });
  }

  const abortController = new AbortController();
  const timeoutId = setTimeout(() => abortController.abort(), 4500);

  try {
    const body = {
      model: modelId,
      temperature: 0.3,
      max_tokens: 24,
      messages: [
        {
          role: "system",
          content:
            "Generate a crisp 3 to 5 word title summarizing this chat. Output ONLY the plain title with no quotes, markdown, or trailing punctuation.",
        },
        {
          role: "user",
          content: cleanReply
            ? `User: ${cleanPrompt}\nAssistant: ${cleanReply}`
            : `User: ${cleanPrompt}`,
        },
      ],
    };
    if (groq) {
      body.reasoning_effort = "none";
    }

    const completion = await client.chat.completions.create(body, {
      signal: abortController.signal,
    });
    const generated = completion?.choices?.[0]?.message?.content || "";
    const title = sanitizeAiTitle(generated, fallbackTitle);
    return res.json({
      title,
      source: title === fallbackTitle ? "fallback" : "ai",
    });
  } catch {
    return res.json({ title: fallbackTitle, source: "fallback" });
  } finally {
    clearTimeout(timeoutId);
  }
});

router.post("/chat", async (req, res) => {
  const {
    messages,
    model,
    systemPrompt,
    temperature,
    nickname,
    attachments,
    documentContext,
    conversationSummary,
    webSearch,
    mode: requestedMode,
    dataAnalysisSummary,
    memories,
    projectContext,
    stylePrefs,
    temporary,
    temporaryPersonalization,
    activeSkill,
  } = req.body ?? {};

  // Backend-enforced Temporary Chat privacy flags
  const isTemporary = temporary === true;
  const allowTempPersonalization = temporaryPersonalization === true;
  const effectiveMemories =
    isTemporary && !allowTempPersonalization ? [] : memories;
  const effectiveStylePrefs =
    isTemporary && !allowTempPersonalization ? null : stylePrefs;
  const effectiveNickname =
    isTemporary && !allowTempPersonalization ? "" : nickname;

  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({
      error: "A non-empty messages array is required.",
      code: "BAD_REQUEST",
      resetInSeconds: 0,
    });
  }

  // Strip poisoned refusals and apply rolling context summarization (>14 messages)
  const strippedMessages = stripRefusalsFromHistory(messages);
  const contextResult = await manageConversationContext(strippedMessages, {
    conversationSummary,
    maxHistory: MAX_HISTORY_MESSAGES,
  });
  const rawRecent = contextResult.recentMessages;
  const rollingSummary = contextResult.summary;

  const lastMessageRaw = rawRecent[rawRecent.length - 1];
  const rawAttachments = Array.isArray(attachments)
    ? attachments
    : Array.isArray(lastMessageRaw?.attachments)
      ? lastMessageRaw.attachments
      : [];

  // Collect all unique uploaded study documents across active chat turns
  const activeDocs = [];
  const seenDocKeys = new Set();
  const pushDoc = (doc) => {
    if (!doc || typeof doc.text !== "string" || !doc.text.trim()) return;
    if (doc.type && doc.type !== "document") return;
    const safeName =
      String(doc.name || "attachment")
        .replace(/["\r\n]/g, "")
        .trim()
        .slice(0, 120) || "attachment";
    const dedupeKey = `${safeName}:${doc.text.length}:${doc.text.slice(0, 80)}`;
    if (seenDocKeys.has(dedupeKey)) return;
    seenDocKeys.add(dedupeKey);
    activeDocs.push({ name: safeName, text: doc.text });
  };

  if (Array.isArray(documentContext)) {
    for (const doc of documentContext) pushDoc(doc);
  }
  for (const msg of rawRecent) {
    if (Array.isArray(msg?.attachments)) {
      for (const att of msg.attachments) pushDoc(att);
    }
  }
  for (const att of rawAttachments) pushDoc(att);

  const hasProjectFiles = Boolean(
    Array.isArray(projectContext?.files) &&
      projectContext.files.some(
        (f) => f && typeof f.text === "string" && f.text.trim().length > 0
      )
  );
  const hasDocuments = activeDocs.length > 0 || hasProjectFiles;

  const imgAttachments = rawAttachments.filter(
    (att) =>
      att &&
      att.type === "image" &&
      typeof att.dataUrl === "string" &&
      /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(att.dataUrl)
  );
  const hasImages = imgAttachments.length > 0;

  const defaultRequested = getGroqClient()
    ? DEFAULT_MODEL_ID
    : process.env.DEFAULT_MODEL || DEFAULT_OPENROUTER_MODEL;
  const requestedModel = model || defaultRequested;

  const { primary, attempts } = buildAttemptSequence(requestedModel, {
    hasImages,
    hasDocuments,
  });

  if (hasDocuments && isGptOssModel(requestedModel) && attempts.length > 0 && !isTemporary) {
    console.warn(
      `[ONE7 AI] Bypassing ${requestedModel} for uploaded study document -> routing to ${attempts[0].fullId}`
    );
  }

  if (attempts.length === 0) {
    return res.status(503).json({
      error: hasImages
        ? "No vision-capable AI provider API key is configured. Please add GROQ_API_KEY or OPENROUTER_API_KEY on the server."
        : "No AI provider API key is configured. Please add GROQ_API_KEY or OPENROUTER_API_KEY in backend/.env or Render environment variables.",
      code: "MODEL_UNAVAILABLE",
      resetInSeconds: 0,
    });
  }

  const hasDataStats = Boolean(
    dataAnalysisSummary && typeof dataAnalysisSummary === "object"
  );
  const lastUserQuery =
    [...rawRecent].reverse().find((m) => m.role === "user")?.content || "";
  const orchestration = orchestrateRequest({
    message: lastUserQuery,
    history: rawRecent,
    requestedMode,
    webSearch,
    hasImages,
    hasDataStats,
    stylePrefs: effectiveStylePrefs,
    activeSkill,
  });
  const effectiveMode = orchestration.mode;
  const { style: conversationStyle, analysis: languageAnalysis } =
    resolveConversationStyle({
      latestMessage: lastUserQuery,
      history: rawRecent,
      userStylePrefs: effectiveStylePrefs,
      memories: effectiveMemories,
    });
  const customPrompt =
    typeof systemPrompt === "string" && systemPrompt.trim()
      ? systemPrompt.trim()
      : SYSTEM_PROMPT;
  const cleanNickname = sanitizeNickname(effectiveNickname);

  const numericTemperature =
    typeof temperature === "number"
      ? temperature
      : typeof temperature === "string" && temperature.trim() !== ""
        ? Number(temperature)
        : NaN;
  const resolvedTemperature = Number.isFinite(numericTemperature)
    ? Math.min(2, Math.max(0, numericTemperature))
    : 0.55;

  const controller = new AbortController();
  let tokensSent = false;
  let keepaliveTimer = null;

  const clearKeepalive = () => {
    if (keepaliveTimer) {
      clearInterval(keepaliveTimer);
      keepaliveTimer = null;
    }
  };

  res.once("close", () => {
    clearKeepalive();
    if (!res.writableEnded) {
      controller.abort();
    }
  });

  const openSseStream = () => {
    if (res.headersSent) return;
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();
    if (!keepaliveTimer) {
      keepaliveTimer = setInterval(() => {
        if (res.writableEnded || controller.signal.aborted) {
          clearKeepalive();
          return;
        }
        try {
          res.write(": keepalive\n\n");
        } catch {
          clearKeepalive();
        }
      }, SSE_KEEPALIVE_INTERVAL_MS);
    }
  };

  // Flush headers & start keepalive immediately so Render/mobile proxies never drop cold starts
  openSseStream();

  let webSearchBlock = "";
  let researchSteeringRequirements = [];
  const emitSseEvent = (payload) => {
    if (controller.signal.aborted || res.writableEnded) return;
    openSseStream();
    try {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    } catch {
      // Ignore write errors on closing stream
    }
  };

  if (
    effectiveMode === "deep_research" &&
    typeof lastUserQuery === "string" &&
    lastUserQuery.trim()
  ) {
    const cleanTopic = lastUserQuery.replace(/\s+/g, " ").trim().slice(0, 260);
    const groqClient = getGroqClient();
    const openrouterClient = getClientForProvider("openrouter");
    const plannerClient = groqClient || openrouterClient;
    const plannerModel = groqClient
      ? GROQ_QWEN_MODEL.slice("groq:".length)
      : DEFAULT_OPENROUTER_MODEL;

    const plannerFn = plannerClient
      ? async (topic) => {
          const pAbort = new AbortController();
          const pTimer = setTimeout(() => pAbort.abort(), 5000);
          try {
            const pBody = {
              model: plannerModel,
              temperature: 0.2,
              max_tokens: 180,
              messages: [
                {
                  role: "system",
                  content:
                    'Return ONLY a JSON array of exactly 3 focused, non-overlapping web search queries covering different angles of the topic. No prose, no markdown fences.',
                },
                { role: "user", content: topic },
              ],
            };
            if (groqClient) pBody.reasoning_effort = "none";
            const completion = await plannerClient.chat.completions.create(pBody, {
              signal: pAbort.signal,
            });
            return completion?.choices?.[0]?.message?.content || "";
          } finally {
            clearTimeout(pTimer);
          }
        }
      : null;

    try {
      const research = await runDeepResearch(cleanTopic, {
        emit: emitSseEvent,
        plannerFn,
        signal: controller.signal,
      });
      if (controller.signal.aborted || res.writableEnded) return;
      if (research.sources.length > 0) {
        webSearchBlock = formatSourcesForPrompt(research.sources);
      }
      if (
        Array.isArray(research.updatedRequirements) &&
        research.updatedRequirements.length > 0
      ) {
        researchSteeringRequirements = research.updatedRequirements;
      }
    } catch {
      emitSseEvent({ type: "tool.completed", tool: "deep_research" });
    }
  } else if (
    (webSearch === true || orchestration.autoWebSearch) &&
    typeof lastUserQuery === "string" &&
    lastUserQuery.trim()
  ) {
    openSseStream();
    const cleanQuery = lastUserQuery.replace(/\s+/g, " ").trim().slice(0, 260);
    emitSseEvent({
      type: "tool.started",
      tool: "web_search",
      query: cleanQuery,
    });
    try {
      const searchResult = await runWebSearch(cleanQuery, { maxResults: 5 });
      if (controller.signal.aborted || res.writableEnded) {
        return;
      }
      if (searchResult.sources.length > 0) {
        emitSseEvent({
          type: "citations",
          sources: searchResult.sources,
        });
        webSearchBlock = formatSourcesForPrompt(searchResult.sources);
      }
      emitSseEvent({
        type: "tool.completed",
        tool: "web_search",
        provider: searchResult.provider,
      });
    } catch {
      emitSseEvent({
        type: "tool.completed",
        tool: "web_search",
        provider: "fallback",
      });
    }
  }

  const dataStatsBlock = hasDataStats
    ? `Verified client-side dataAnalysisSummary (use ONLY these exact computed numbers):\n${JSON.stringify(dataAnalysisSummary).slice(0, 8000)}`
    : "";
  const steeringBlock =
    researchSteeringRequirements.length > 0
      ? `Live User Refinements (prioritize while preserving earlier research findings):\n${researchSteeringRequirements.map((r, idx) => `${idx + 1}. ${r}`).join("\n")}`
      : "";
  const extraDirectives = [
    ...orchestration.systemDirectives,
    ...(steeringBlock ? [steeringBlock] : []),
    ...(dataStatsBlock ? [dataStatsBlock] : []),
  ];

  const buildUpstreamMessages = (maxDocCharsBudget) => {
    const projectDocBudget = hasProjectFiles
      ? activeDocs.length > 0
        ? Math.floor(maxDocCharsBudget * 0.55)
        : maxDocCharsBudget
      : 0;
    const personalization = buildPersonalizationContext({
      memories: effectiveMemories,
      projectContext,
      userQuery: lastUserQuery,
      maxDocBudget: projectDocBudget,
    });
    const fullSystemPrompt = buildReplySystemPrompt({
      istDateTime: formatIstDateTime(),
      style: conversationStyle,
      analysis: languageAnalysis,
      nickname: cleanNickname,
      customPrompt,
      hasDocuments,
      personalizationBlock: personalization.systemBlock,
      webSearchBlock,
      summaryBlock: rollingSummary,
      extraDirectives,
    });

    const usedProjectChars = personalization.projectDocs.reduce(
      (sum, doc) => sum + doc.text.length,
      0
    );
    const injectedDocKeys = new Set();
    let remainingDocChars = Math.max(0, maxDocCharsBudget - usedProjectChars);

    const formatDocsBlock = (docs) => {
      const blocks = [];
      for (const doc of docs) {
        if (remainingDocChars <= 0) break;
        const safeName =
          String(doc.name || "attachment")
            .replace(/["\r\n]/g, "")
            .trim()
            .slice(0, 120) || "attachment";
        const key = `${safeName}:${doc.text.length}:${doc.text.slice(0, 80)}`;
        if (injectedDocKeys.has(key)) continue;
        injectedDocKeys.add(key);

        const snippet = sliceDocumentSmartly(
          doc.text,
          remainingDocChars,
          lastUserQuery
        );
        remainingDocChars -= Math.min(doc.text.length, remainingDocChars);
        blocks.push(`Attached file "${safeName}":\n---\n${snippet}\n---`);
      }
      if (blocks.length === 0) return "";
      return `User-uploaded study notes/practice problems for self-study tutoring:\n\n${blocks.join("\n\n")}`;
    };

    const messagesList = rawRecent.map((msg, idx) => {
      const baseRole = msg.role === "assistant" ? "assistant" : "user";
      const baseContent = typeof msg.content === "string" ? msg.content : "";
      const isLast = idx === rawRecent.length - 1;

      if (baseRole !== "user") {
        return { role: baseRole, content: baseContent };
      }

      const turnDocs = Array.isArray(msg?.attachments)
        ? msg.attachments.filter(
            (att) =>
              att &&
              att.type === "document" &&
              typeof att.text === "string" &&
              att.text.trim().length > 0
          )
        : [];
      const docBlock = turnDocs.length > 0 ? formatDocsBlock(turnDocs) : "";

      let textContent = baseContent.trim();
      if (docBlock) {
        textContent = textContent
          ? `${docBlock}\n\nUser request:\n${textContent}`
          : `${docBlock}\n\nUser request:\nAnalyze this file and summarize the key points.`;
      }

      if (isLast && hasImages) {
        const promptText =
          textContent || "Analyze this image and describe the key details clearly.";
        return {
          role: "user",
          content: [
            { type: "text", text: promptText },
            ...imgAttachments.slice(0, 4).map((img) => ({
              type: "image_url",
              image_url: { url: img.dataUrl },
            })),
          ],
        };
      }

      return { role: "user", content: textContent };
    });

    // Ensure any document passed via documentContext (or dropped by message slicing) is still included
    const remainingDocs = activeDocs.filter((doc) => {
      const key = `${doc.name}:${doc.text.length}:${doc.text.slice(0, 80)}`;
      return !injectedDocKeys.has(key);
    });
    if (remainingDocs.length > 0) {
      const fallbackDocBlock = formatDocsBlock(remainingDocs);
      if (fallbackDocBlock) {
        messagesList.unshift({
          role: "user",
          content: fallbackDocBlock,
        });
      }
    }

    if (personalization.projectFilesBlock) {
      messagesList.unshift({
        role: "user",
        content: `Reference files pinned to this project:\n\n${personalization.projectFilesBlock}`,
      });
    }

    return [
      { role: "system", content: fullSystemPrompt },
      ...mergeConsecutiveSameRoleMessages(messagesList),
    ];
  };

  const streamAttempt = async (target, fallbackFrom = null) => {
    const client = getClientForProvider(target.provider);
    if (!client) {
      const missingKeyErr = new Error(
        `${target.provider.toUpperCase()} API key is not configured.`
      );
      missingKeyErr.status = 503;
      throw missingKeyErr;
    }

    const attemptController = new AbortController();
    let timedOut = false;

    const onClientAbort = () => attemptController.abort();
    if (controller.signal.aborted) {
      attemptController.abort();
    } else {
      controller.signal.addEventListener("abort", onClientAbort, { once: true });
    }

    const timeoutMs = hasImages
      ? VISION_FIRST_TOKEN_TIMEOUT_MS
      : FIRST_TOKEN_TIMEOUT_MS;
    const firstTokenTimer = setTimeout(() => {
      timedOut = true;
      attemptController.abort();
    }, timeoutMs);

    let metaSent = false;
    let emittedContentChars = 0;

    try {
      const isGroqGptOss =
        target.provider === "groq" && isGptOssModel(target.upstreamModel);
      const isGroqQwen =
        target.provider === "groq" && target.upstreamModel === "qwen/qwen3.8-27b";
      const docCharBudget =
        target.provider === "groq" ? MAX_GROQ_DOC_CHARS : MAX_EXTRACTED_DOC_CHARS;
      const requestBody = {
        model: target.upstreamModel,
        messages: buildUpstreamMessages(docCharBudget),
        temperature: resolvedTemperature,
        stream: true,
      };
      if (isGroqQwen) {
        requestBody.reasoning_effort = "none";
      } else if (isGroqGptOss) {
        requestBody.reasoning_effort = "low";
      }

      let stream;
      try {
        stream = await client.chat.completions.create(requestBody, {
          signal: attemptController.signal,
        });
      } catch (createErr) {
        const errMsg = String(
          createErr?.message || createErr?.error?.message || ""
        );
        if (
          (isGroqGptOss || isGroqQwen) &&
          Number(createErr?.status) === 400 &&
          /reasoning_effort/i.test(errMsg)
        ) {
          const { reasoning_effort: _ignored, ...bodyWithoutEffort } = requestBody;
          stream = await client.chat.completions.create(bodyWithoutEffort, {
            signal: attemptController.signal,
          });
        } else {
          throw createErr;
        }
      }

      // Smart refusal guard + streaming <think>...</think> stripper enabled on ALL chats
      const refusalMaxLen = hasDocuments
        ? REFUSAL_CHECK_MAX_LEN_DOC
        : REFUSAL_CHECK_MAX_LEN_NORMAL;
      const thinkStripper = createThinkBlockStripper();
      let refusalBuffer = "";
      let refusalBufferFlushed = false;

      const writeContentChunk = (textChunk) => {
        if (!textChunk) return;
        if (!res.headersSent) {
          openSseStream();
        }
        if (fallbackFrom && !metaSent) {
          res.write(
            `data: ${JSON.stringify({
              meta: {
                fallbackFrom,
                modelUsed: target.fullId,
                provider: target.provider,
              },
            })}\n\n`
          );
          metaSent = true;
        }
        res.write(`data: ${JSON.stringify({ content: textChunk })}\n\n`);
        emittedContentChars += textChunk.length;
        tokensSent = true;
      };

      const handleVisibleText = (rawVisible) => {
        if (!rawVisible) return;
        if (!refusalBufferFlushed) {
          refusalBuffer += rawVisible;
          const normalizedBuf = normalizeApostrophes(refusalBuffer);
          const mightBeRefusal = isRefusalPrefix(normalizedBuf);
          if (!mightBeRefusal) {
            refusalBufferFlushed = true;
            writeContentChunk(refusalBuffer);
            refusalBuffer = "";
          } else if (normalizedBuf.length >= refusalMaxLen) {
            if (isRefusalResponse(refusalBuffer)) {
              console.warn(
                `[ONE7 AI] Caught refusal prefix on ${target.fullId} — switching model family`
              );
              const refusalErr = new Error(
                "Model produced a false-positive refusal."
              );
              refusalErr.code = "FALSE_POSITIVE_REFUSAL";
              refusalErr.status = 503;
              throw refusalErr;
            }
            refusalBufferFlushed = true;
            writeContentChunk(refusalBuffer);
            refusalBuffer = "";
          }
        } else {
          writeContentChunk(rawVisible);
        }
      };

      for await (const chunk of stream) {
        if (controller.signal.aborted || res.writableEnded) {
          break;
        }

        if (chunk?.error) {
          const streamErr = new Error(
            chunk.error.message || "Provider returned error"
          );
          streamErr.status = chunk.error.code;
          throw streamErr;
        }

        // Capture visible text content only (strip <think> blocks & ignore reasoning delta tokens)
        const rawContent = chunk.choices?.[0]?.delta?.content;
        if (typeof rawContent === "string" && rawContent.length > 0) {
          const visible = thinkStripper.push(rawContent);
          if (visible.length > 0) {
            clearTimeout(firstTokenTimer);
            handleVisibleText(visible);
          }
        }
      }

      if (controller.signal.aborted || res.writableEnded) {
        return;
      }

      const trailingVisible = thinkStripper.flush();
      if (trailingVisible.length > 0) {
        clearTimeout(firstTokenTimer);
        handleVisibleText(trailingVisible);
      }

      // Catch short or policy refusals (straight or curly apostrophes) before emitting anything
      if (!refusalBufferFlushed && refusalBuffer) {
        if (isRefusalResponse(refusalBuffer)) {
          console.warn(
            `[ONE7 AI] Caught refusal on ${target.fullId} — switching model family`
          );
          const refusalErr = new Error(
            "Model produced a false-positive refusal."
          );
          refusalErr.code = "FALSE_POSITIVE_REFUSAL";
          refusalErr.status = 503;
          throw refusalErr;
        }
        writeContentChunk(refusalBuffer);
        refusalBuffer = "";
      }

      // Never silently finish with zero visible content characters!
      if (emittedContentChars === 0) {
        console.warn(
          `[ONE7 AI] Empty completion (0 chars) from ${target.fullId} — failing over`
        );
        const emptyErr = new Error("Model returned an empty completion.");
        emptyErr.code = "EMPTY_COMPLETION";
        emptyErr.status = 503;
        throw emptyErr;
      }

      clearKeepalive();
      res.write("data: [DONE]\n\n");
      res.end();
    } catch (err) {
      if (timedOut && !controller.signal.aborted) {
        const timeoutErr = new Error(
          `Model timed out after ${Math.round(timeoutMs / 1000)}s.`
        );
        timeoutErr.code = "ETIMEDOUT";
        timeoutErr.status = 504;
        throw timeoutErr;
      }
      throw err;
    } finally {
      clearTimeout(firstTokenTimer);
      controller.signal.removeEventListener("abort", onClientAbort);
    }
  };

  let lastError = null;
  const refusedFamilies = new Set();

  for (let i = 0; i < attempts.length; i += 1) {
    const target = attempts[i];
    if (refusedFamilies.has(getModelFamily(target.fullId))) {
      continue;
    }
    const fallbackFrom = target.fullId !== primary.fullId ? primary.fullId : null;

    if (fallbackFrom && !isTemporary) {
      console.warn(
        `[ONE7 AI] Failing over from ${primary.fullId} -> ${target.fullId} (${target.provider})`
      );
    }

    try {
      await streamAttempt(target, fallbackFrom);
      return;
    } catch (error) {
      if (controller.signal.aborted || error?.name === "AbortError") {
        return;
      }

      lastError = error;
      const info = classifyError(error);
      if (error?.code === "FALSE_POSITIVE_REFUSAL") {
        refusedFamilies.add(getModelFamily(target.fullId));
      }
      if (hasImages && !isTemporary) {
        const safeErrMsg = String(
          error?.error?.message || error?.message || "Unknown vision error"
        )
          .replace(/data:image\/[^"'\s)]+/gi, "[image-data-omitted]")
          .slice(0, 280);
        console.warn(
          `[ONE7 AI] Vision error on ${target.fullId} (status=${error?.status ?? info.status}): ${safeErrMsg}`
        );
      }

      // Once visible tokens have started streaming, we cannot switch models cleanly
      if (tokensSent || !info.retryable || i === attempts.length - 1) {
        clearKeepalive();
        const payload = {
          error: info.message,
          code: info.code,
          resetInSeconds: info.resetInSeconds,
          model: target.fullId,
        };

        if (!res.headersSent) {
          return res.status(info.status).json(payload);
        }

        if (!res.writableEnded) {
          res.write(`data: ${JSON.stringify(payload)}\n\n`);
          res.end();
        }
        return;
      }
    }
  }

  clearKeepalive();
  const finalInfo = classifyError(lastError);
  if (!res.headersSent) {
    return res.status(finalInfo.status).json({
      error: finalInfo.message,
      code: finalInfo.code,
      resetInSeconds: finalInfo.resetInSeconds,
    });
  }
  if (!res.writableEnded) {
    res.write(
      `data: ${JSON.stringify({
        error: finalInfo.message,
        code: finalInfo.code,
        resetInSeconds: finalInfo.resetInSeconds,
      })}\n\n`
    );
    res.end();
  }
});

export default router;
