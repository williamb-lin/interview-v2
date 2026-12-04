// Click-through preview without a real API key: starts the mock Claude endpoint and the app.
// Default is the free quiz mode; MODE=ai npm run dev:mock previews the AI interview with the mock.
// Every AI answer in this mode is scripted (marked [MOCK]) - it is NOT Claude.
import { startMock } from "./mock-anthropic.js";

const mockPort = Number(process.env.MOCK_PORT || 4199);
await startMock(mockPort);
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${mockPort}`;
process.env.ANTHROPIC_API_KEY = "mock-local-not-a-real-key";
process.env.PREVIEW_BANNER ||= process.env.MODE === "ai"
  ? "โหมดพรีวิว: คำตอบ AI เป็นตัวจำลอง (mock) ไม่ใช่ Claude จริง · Preview: AI replies are a mock, not real Claude"
  : "โหมดพรีวิว (ยังไม่เปิดใช้งานจริง) · Preview, not live";
await import("../server.js");
