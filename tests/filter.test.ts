import { describe, expect, it } from "vitest";
import { classifyPage, filterPages, normalizeWhitespace, wordCount } from "@/lib/pdf/filter";
import { buildOutline, chunkPages } from "@/lib/pdf/chunk";

const content =
  "A stack is a linear data structure that follows Last In, First Out. Push adds an item to the top and pop removes the top item in O(1) time.";

describe("admin-slide filter", () => {
  it("keeps real content slides", () => {
    expect(classifyPage(content)).toBeNull();
  });

  it("drops empty and title-only slides", () => {
    expect(classifyPage("")).toBe("empty");
    expect(classifyPage("   \n  ")).toBe("empty");
    expect(classifyPage("Lecture 4\nTrees")).toBe("too-short");
  });

  it.each([
    "Learning Outcomes\nBy the end of this lecture you should be able to explain stacks, queues and their uses",
    "Agenda\nRecap of last week, stacks, queues, linked lists, summary and questions for discussion",
    "Assessment\nIndividual assignment 40% and final exam 60%, submission through Moodle in week ten",
    "Lecturer\nDr Jane Doe, Faculty of Computing, available for consultation during the semester weeks",
    "References\nCormen, T. Introduction to Algorithms, 3rd edition, MIT Press, 2009 and other books",
    "Table of Contents\n1 Arrays 2 Linked lists 3 Stacks 4 Queues 5 Trees 6 Graphs and more topics",
  ])("drops admin heading: %s", (slide) => {
    expect(classifyPage(slide)).toBe("admin-heading");
  });

  it("drops short slides with contact details", () => {
    expect(classifyPage("Contact me if you have problems with the material: jane.doe@apu.edu.my, Room B-07-03")).toBe("contact-details");
  });

  it("keeps a long content slide that merely mentions e-mail", () => {
    const smtp =
      "SMTP is the protocol used to send email between mail servers. A client such as user@example.com hands the message to its outgoing server, which looks up the MX record of the recipient domain and relays the message over TCP port 25. Retrieval uses POP3 or IMAP instead, which are pull protocols, while SMTP is a push protocol.";
    expect(classifyPage(smtp)).toBeNull();
  });

  it("does not drop content slides whose heading merely contains an admin word later", () => {
    expect(classifyPage("Queue applications: printer jobs, CPU scheduling, and breadth-first search in graphs all use a FIFO queue")).toBeNull();
  });

  it("drops cover slides and ignores footer page numbers", () => {
    expect(classifyPage("1\nIntroduction to Data Structures\nLecture 3 · Sample deck for SlideCram")).toBe("title-slide");
    expect(classifyPage("2\nAgenda\nRecap of last week, arrays and linked lists, stacks and queues, trees")).toBe("admin-heading");
    expect(normalizeWhitespace("5\nArrays\nAn array is contiguous.\nPage 5 of 30")).toBe("Arrays\nAn array is contiguous.");
  });

  it("filterPages keeps page numbers and reports dropped pages", () => {
    const res = filterPages([
      { page: 1, text: "Data Structures\nWeek 3" },
      { page: 2, text: "Agenda\nStacks, queues, linked lists, applications and complexity analysis today" },
      { page: 3, text: content },
    ]);
    expect(res.kept.map((p) => p.page)).toEqual([3]);
    expect(res.dropped).toEqual([
      { page: 1, reason: "too-short" },
      { page: 2, reason: "admin-heading" },
    ]);
  });

  it("normalises whitespace and counts words", () => {
    expect(normalizeWhitespace("a \t b\n\n  c\u0000")).toBe("a b\nc");
    expect(wordCount("isn't it a stack?")).toBe(4);
  });
});

describe("chunking", () => {
  it("merges short slides and tags each with [Slide N]", () => {
    const chunks = chunkPages([
      { page: 3, text: content },
      { page: 4, text: content },
    ]);
    expect(chunks).toHaveLength(1);
    expect(chunks[0].page).toBe(3);
    expect(chunks[0].content).toContain("[Slide 3]");
    expect(chunks[0].content).toContain("[Slide 4]");
  });

  it("splits long slides into ~500-token pieces that keep their slide marker", () => {
    const long = Array.from({ length: 80 }, (_, i) => `Sentence number ${i} explains a detail about hash tables and collisions.`).join(" ");
    const chunks = chunkPages([{ page: 9, text: long }]);
    expect(chunks.length).toBeGreaterThan(1);
    chunks.forEach((c) => {
      expect(c.content.length).toBeLessThanOrEqual(2000);
      expect(c.content.startsWith("[Slide 9]")).toBe(true);
    });
  });

  it("builds a compact outline", () => {
    const outline = buildOutline([{ page: 5, text: "Title\nline two" }]);
    expect(outline).toBe("[Slide 5] Title · line two");
  });
});
