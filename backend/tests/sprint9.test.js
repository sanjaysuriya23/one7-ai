import assert from "node:assert/strict";
import http from "node:http";
import { describe, it } from "node:test";
import { app } from "../server.js";
import {
  getActiveResearchRunCount,
  runDeepResearch,
  steerResearchRun,
} from "../src/services/deepResearch.js";
import {
  analyzeMeetingTranscript,
  parseMeetingReportJson,
} from "../src/services/meetingIntel.js";

function withServer(fn) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", async () => {
      const addr = server.address();
      const baseUrl = `http://127.0.0.1:${addr.port}`;
      try {
        await fn(baseUrl);
        server.close(() => resolve());
      } catch (err) {
        server.close(() => reject(err));
      }
    });
  });
}

describe("Sprint 9: Meeting Intelligence (analyzeMeetingTranscript)", () => {
  it("parses strict structured JSON report cleanly via mocked provider", async () => {
    const mockReply = JSON.stringify({
      title: "Sprint 9 Kickoff",
      summary: "Aligned on desktop layout, meeting recorder, and live research steering.",
      keyDecisions: ["Keep mobile UI unchanged", "Cap meeting audio at 24 MB"],
      actionItems: [
        { task: "Implement MeetingsView", owner: "Sanjay", due: "Friday" },
      ],
      followUpDraft: "Subject: Sprint 9 Recap\n\nHi team, we aligned on all 3 milestones.",
    });

    const { report, modelUsed } = await analyzeMeetingTranscript({
      transcript: "We discussed Sprint 9 milestones and agreed to cap audio at 24 MB.",
      title: "Kickoff",
      providerCallFn: async () => ({ content: mockReply, model: "groq:test" }),
    });

    assert.equal(modelUsed, "groq:test");
    assert.equal(report.title, "Sprint 9 Kickoff");
    assert.equal(report.keyDecisions.length, 2);
    assert.equal(report.actionItems.length, 1);
    assert.equal(report.actionItems[0].owner, "Sanjay");
    assert.match(report.followUpDraft, /Sprint 9 Recap/);
  });

  it("falls back gracefully on malformed non-JSON model replies", () => {
    const report = parseMeetingReportJson(
      "Here is a plain summary without JSON formatting.",
      "Weekly Sync",
      "Discussed roadmap."
    );
    assert.equal(report.title, "Weekly Sync");
    assert.match(report.summary, /plain summary/);
    assert.deepEqual(report.keyDecisions, []);
    assert.deepEqual(report.actionItems, []);
    assert.match(report.followUpDraft, /Weekly Sync/);
  });

  it("returns 400 from POST /api/meetings/analyze when transcript and audio are missing", async () => {
    await withServer(async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/meetings/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Empty meeting" }),
      });
      assert.equal(res.status, 400);
      const body = await res.json();
      assert.match(body.error, /transcript|audio/i);
    });
  });
});

describe("Sprint 9: Deep Research live steering", () => {
  it("queues steering instructions mid-run, preserves prior sources, injects requirements, and cleans up activeResearchRuns", async () => {
    const events = [];
    const queriesExecuted = [];
    let capturedResearchId = null;

    const result = await runDeepResearch("edge AI inference", {
      emit: (evt) => {
        events.push(evt);
        if (evt.type === "tool.started" && evt.researchId) {
          capturedResearchId = evt.researchId;
        }
      },
      plannerFn: async () =>
        JSON.stringify([
          "edge AI inference benchmarks",
          "edge AI quantization trade-offs",
        ]),
      searchFn: async (query) => {
        queriesExecuted.push(query);
        // Queue a live refinement right during the first sub-query
        if (queriesExecuted.length === 1 && capturedResearchId) {
          const steerRes = steerResearchRun(
            capturedResearchId,
            "focus on mobile NPU latency"
          );
          assert.equal(steerRes.ok, true);
          assert.equal(steerRes.queuedCount, 1);
        }
        return {
          sources: [
            {
              title: `Result for ${query}`,
              url: `https://example.com/${queriesExecuted.length}`,
              domain: "example.com",
              snippet: `Evidence covering ${query}`,
            },
          ],
        };
      },
    });

    assert.ok(capturedResearchId);
    assert.ok(
      queriesExecuted.some((q) => q.includes("focus on mobile NPU latency")),
      "Expected follow-up search incorporating steering refinement"
    );
    assert.ok(
      result.sources.some((s) => s.url === "https://example.com/1"),
      "Prior sources must be preserved after mid-run refinement"
    );
    assert.deepEqual(result.updatedRequirements, [
      "focus on mobile NPU latency",
    ]);
    assert.ok(
      events.some(
        (e) =>
          e.type === "tool.progress" &&
          String(e.step).includes("Updating plan with your refinement")
      )
    );
    // Registry MUST be cleaned up after completion
    assert.equal(getActiveResearchRunCount(), 0);
  });

  it("returns 404 from POST /api/research/:id/steer on unknown or completed research IDs", async () => {
    await withServer(async (baseUrl) => {
      const res = await fetch(
        `${baseUrl}/api/research/non-existent-id/steer`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ instruction: "add pricing comparison" }),
        }
      );
      assert.equal(res.status, 404);
      const body = await res.json();
      assert.match(body.error, /no longer active/i);
    });
  });

  it("returns 400 from POST /api/research/:id/steer when instruction is blank", async () => {
    await withServer(async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/research/any-id/steer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instruction: "   " }),
      });
      assert.equal(res.status, 400);
    });
  });
});
