import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  deduplicateAndRankSources,
  runDeepResearch,
} from "../src/services/deepResearch.js";
import { hasLiveInfoIntent, orchestrateRequest } from "../src/services/orchestrator.js";
import { buildStudyModeDirective, detectStudyCommand } from "../src/services/studyMode.js";
import { analyzeDataFile } from "../../frontend/src/features/analysis/dataAnalyzer.js";

describe("orchestrator.orchestrateRequest", () => {
  it("routes explicit modes cleanly", () => {
    assert.equal(
      orchestrateRequest({ message: "Compare vector DBs", requestedMode: "deep_research" }).mode,
      "deep_research"
    );
    assert.equal(
      orchestrateRequest({ message: "Teach me graphs", requestedMode: "study" }).mode,
      "study"
    );
    assert.equal(
      orchestrateRequest({ message: "Build a dashboard", requestedMode: "space" }).mode,
      "space"
    );
    assert.equal(
      orchestrateRequest({ message: "Summarize sales", hasDataStats: true }).mode,
      "data_analysis"
    );
  });

  it("auto-elevates /quiz and /flashcards to study mode", () => {
    assert.equal(orchestrateRequest({ message: "/quiz Discrete Math" }).mode, "study");
    assert.equal(orchestrateRequest({ message: "/flashcards TCP/IP" }).mode, "study");
  });

  it("detects live-info intent for autoWebSearch unless explicitly disabled", () => {
    assert.equal(hasLiveInfoIntent("What is the latest Bitcoin current price today?"), true);
    const autoOn = orchestrateRequest({
      message: "What is the latest AI news today?",
      requestedMode: "chat",
    });
    assert.equal(autoOn.autoWebSearch, true);

    const disabled = orchestrateRequest({
      message: "What is the latest AI news today?",
      requestedMode: "chat",
      webSearch: false,
    });
    assert.equal(disabled.autoWebSearch, false);

    const staticQ = orchestrateRequest({
      message: "Explain binary search trees",
      requestedMode: "chat",
    });
    assert.equal(staticQ.autoWebSearch, false);
  });
});

describe("deepResearch — planner, deduplication & SSE sequence", () => {
  it("deduplicates URLs across batches and emits ordered SSE progress events", async () => {
    const events = [];
    const searchCalls = [];

    const result = await runDeepResearch("Rust vs Go backend performance", {
      emit: (evt) => events.push(evt),
      plannerFn: async () =>
        JSON.stringify([
          "Rust vs Go throughput benchmark",
          "Rust vs Go memory footprint",
          "Rust vs Go developer productivity",
        ]),
      searchFn: async (q) => {
        searchCalls.push(q);
        return {
          sources: [
            {
              title: "Shared Benchmark",
              url: "https://example.com/bench/",
              domain: "example.com",
              snippet: "Rust uses less memory under high concurrency.",
            },
            {
              title: `Unique for ${searchCalls.length}`,
              url: `https://site${searchCalls.length}.dev/article`,
              domain: `site${searchCalls.length}.dev`,
              snippet: "Detailed comparison analysis.",
            },
          ],
        };
      },
    });

    assert.equal(searchCalls.length, 3);
    assert.equal(result.sources.length, 4); // 1 deduplicated shared + 3 unique
    assert.equal(result.sources[0].url, "https://example.com/bench/");

    const eventTypes = events.map((e) => e.type);
    assert.equal(eventTypes[0], "tool.started");
    assert.ok(eventTypes.includes("tool.progress"));
    assert.ok(eventTypes.includes("citations"));
    assert.equal(eventTypes[eventTypes.length - 1], "tool.completed");

    const dedup = deduplicateAndRankSources([
      [
        { title: "A", url: "https://a.com/x#top", snippet: "s1" },
        { title: "B", url: "https://a.com/x/", snippet: "longer snippet s2" },
      ],
    ]);
    assert.equal(dedup.length, 1);
    assert.equal(dedup[0].snippet, "longer snippet s2");
  });
});

describe("studyMode — Socratic tutor & slash commands", () => {
  it("parses /quiz and /flashcards and returns tailored Socratic directives", () => {
    assert.deepEqual(detectStudyCommand("/quiz Predicate Logic"), {
      command: "quiz",
      topic: "Predicate Logic",
    });
    assert.deepEqual(detectStudyCommand("/flashcards OS Scheduling"), {
      command: "flashcards",
      topic: "OS Scheduling",
    });

    const quizDir = buildStudyModeDirective({ message: "/quiz Recursion" });
    assert.ok(quizDir.includes("5-question quiz"));
    assert.ok(quizDir.includes("Do NOT reveal all answers right away"));

    const flashDir = buildStudyModeDirective({ message: "/flashcards SQL Joins" });
    assert.ok(flashDir.includes("```one7-flashcards"));
    assert.ok(flashDir.toLowerCase().includes("flashcard"));

    const socraticDir = buildStudyModeDirective({ message: "Teach me Big O" });
    assert.ok(socraticDir.includes("ONE small, digestible step"));
    assert.ok(socraticDir.includes("EXACTLY ONE"));
  });
});

describe("dataAnalyzer — deterministic CSV & JSON stats", () => {
  it("computes exact sum, mean, median, min, max, missing counts, and group-by sums with quoted CSV fields", () => {
    const csv = [
      'item,category,revenue',
      '"Widget, Pro",Hardware,100',
      'Cable,Hardware,50',
      'Course,Software,200',
      'Plugin,Software,',
      'App,Software,150',
    ].join("\n");

    const stats = analyzeDataFile(csv, "sales.csv");
    assert.equal(stats.rowCount, 5);
    assert.deepEqual(stats.numericStats.revenue, {
      count: 4,
      sum: 500,
      mean: 125,
      min: 50,
      max: 200,
      median: 125,
    });
    const revCol = stats.columns.find((c) => c.name === "revenue");
    assert.equal(revCol.missingCount, 1);

    const grouped = stats.groupBySums["category -> sum(revenue)"];
    assert.ok(Array.isArray(grouped));
    assert.equal(grouped[0].group, "Software");
    assert.equal(grouped[0].sum, 350);
    assert.equal(grouped[1].group, "Hardware");
    assert.equal(grouped[1].sum, 150);

    // JSON array input
    const jsonStats = analyzeDataFile(
      JSON.stringify([
        { name: "A", score: 10 },
        { name: "B", score: 20 },
        { name: "C", score: 30 },
      ]),
      "scores.json"
    );
    assert.equal(jsonStats.rowCount, 3);
    assert.equal(jsonStats.numericStats.score.sum, 60);
    assert.equal(jsonStats.numericStats.score.median, 20);
  });
});
