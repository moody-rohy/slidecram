/**
 * Builds public/sample/intro-to-data-structures.pdf, an original 16-slide
 * sample lecture written for this project (no copyrighted material). It
 * deliberately includes admin slides (agenda, outcomes, contact, assessment,
 * Q&A) so the filter can be seen working.
 *
 *   npm run sample-pdf
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

type Slide = { title: string; bullets?: string[]; subtitle?: string };

const slides: Slide[] = [
  { title: "Introduction to Data Structures", subtitle: "Lecture 3 · Sample deck for SlideCram" },
  { title: "Agenda", bullets: ["Recap of last week", "Arrays and linked lists", "Stacks and queues", "Hash tables", "Trees", "Big-O summary", "Questions"] },
  { title: "Learning Outcomes", bullets: ["Explain the trade-offs between common linear data structures", "Choose a suitable data structure for a given problem", "State the time complexity of basic operations"] },
  {
    title: "What is a data structure?",
    bullets: [
      "A data structure is a way of organising data in memory so that it can be accessed and modified efficiently.",
      "An Abstract Data Type (ADT) describes WHAT operations are allowed (e.g. push, pop); a data structure describes HOW they are implemented.",
      "Choosing the right structure changes the time complexity of the operations your program performs most often.",
    ],
  },
  {
    title: "Arrays",
    bullets: [
      "An array stores elements of the same type in one contiguous block of memory.",
      "Access by index is O(1) because the address is computed as base + index × element size.",
      "Inserting or deleting in the middle is O(n) because later elements must be shifted.",
      "A static array has a fixed size; a dynamic array (e.g. ArrayList) doubles its capacity when full, giving amortised O(1) append.",
    ],
  },
  {
    title: "Linked Lists",
    bullets: [
      "A linked list is a sequence of nodes; each node holds a value and a pointer to the next node.",
      "Singly linked: pointer to next only. Doubly linked: pointers to next and previous, allowing backward traversal.",
      "Insert or delete at a known node is O(1), but finding the i-th element is O(n) because you must traverse from the head.",
      "Extra memory is needed for the pointers, and nodes are not cache-friendly.",
    ],
  },
  {
    title: "Arrays vs Linked Lists",
    bullets: [
      "Random access: array O(1), linked list O(n).",
      "Insert/delete in the middle: array O(n) shifting, linked list O(1) once the node is found.",
      "Memory: array is contiguous and compact; linked list uses extra pointer memory per node.",
      "Use an array when you read by index often; use a linked list when you insert and delete often.",
    ],
  },
  {
    title: "Stacks",
    bullets: [
      "A stack is a Last In, First Out (LIFO) collection: the last item added is the first removed.",
      "push(x) adds to the top, pop() removes the top, peek() reads the top without removing it. All are O(1).",
      "Applications: undo in editors, the function call stack, checking balanced brackets, depth-first search.",
      "Stack overflow happens when pushing onto a full fixed-size stack (or when recursion is too deep).",
    ],
  },
  {
    title: "Queues",
    bullets: [
      "A queue is a First In, First Out (FIFO) collection: items leave in the order they arrived.",
      "enqueue(x) adds at the rear and dequeue() removes from the front, both O(1).",
      "A circular queue reuses array space by wrapping the rear index around to the start with modulo arithmetic.",
      "A priority queue removes the highest-priority item first instead of the oldest; it is usually built with a heap.",
      "Applications: printer job scheduling, CPU scheduling, breadth-first search.",
    ],
  },
  {
    title: "Hash Tables",
    bullets: [
      "A hash table maps keys to values using a hash function that converts a key into an array index.",
      "Average-case insert, search and delete are O(1); the worst case is O(n) when many keys collide.",
      "A collision happens when two keys hash to the same index.",
      "Chaining stores colliding entries in a linked list at that index; open addressing probes for the next free slot (e.g. linear probing).",
      "Load factor = number of entries / table size. When it grows too high (e.g. above 0.75) the table is resized and rehashed.",
    ],
  },
  {
    title: "Trees",
    bullets: [
      "A tree is a hierarchical structure of nodes with one root; every other node has exactly one parent.",
      "A binary tree node has at most two children (left and right). A leaf is a node with no children.",
      "The height of a tree is the number of edges on the longest path from the root to a leaf.",
      "Binary Search Tree (BST) property: left subtree keys < node key < right subtree keys.",
      "BST search, insert and delete are O(log n) when balanced but O(n) when the tree degenerates into a list.",
    ],
  },
  {
    title: "Tree Traversals",
    bullets: [
      "Pre-order: Root, Left, Right. Used to copy a tree.",
      "In-order: Left, Root, Right. On a BST it visits keys in sorted order.",
      "Post-order: Left, Right, Root. Used to delete a tree or evaluate expression trees.",
      "Level-order visits nodes level by level using a queue (breadth-first).",
    ],
  },
  {
    title: "Big-O Summary",
    bullets: [
      "Big-O notation describes how running time grows with input size n, in the worst case.",
      "O(1) constant < O(log n) logarithmic < O(n) linear < O(n log n) < O(n²) quadratic.",
      "Array index O(1); linked list search O(n); stack/queue push/pop O(1); hash table lookup O(1) average; balanced BST search O(log n).",
    ],
  },
  { title: "Assessment", bullets: ["Lab exercises 20%", "Individual assignment 30% (due Week 10 on Moodle)", "Final exam 50%"] },
  { title: "Lecturer", bullets: ["Dr. Sample Lecturer", "Email: sample.lecturer@example.edu", "Consultation hours: Tuesday 2-4 pm, Room B-07-03"] },
  { title: "Questions?", subtitle: "Thank you" },
];

async function main() {
  const pdf = await PDFDocument.create();
  pdf.setTitle("Introduction to Data Structures (SlideCram sample)");
  pdf.setAuthor("SlideCram");
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = 960;
  const H = 540;
  const ink = rgb(0.11, 0.11, 0.1);
  const accent = rgb(0.23, 0.36, 0.86);

  const wrap = (text: string, size: number, max: number) => {
    const lines: string[] = [];
    let line = "";
    for (const word of text.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (regular.widthOfTextAtSize(next, size) > max && line) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
    return lines;
  };

  slides.forEach((s, i) => {
    const page = pdf.addPage([W, H]);
    page.drawRectangle({ x: 0, y: H - 8, width: W, height: 8, color: accent });
    page.drawText(`${i + 1}`, { x: W - 50, y: 24, size: 12, font: regular, color: rgb(0.5, 0.5, 0.5) });
    if (!s.bullets) {
      page.drawText(s.title, { x: 70, y: H / 2 + 10, size: 40, font: bold, color: ink });
      if (s.subtitle) page.drawText(s.subtitle, { x: 70, y: H / 2 - 30, size: 20, font: regular, color: rgb(0.35, 0.35, 0.35) });
      return;
    }
    page.drawText(s.title, { x: 60, y: H - 80, size: 30, font: bold, color: ink });
    let y = H - 135;
    const size = s.bullets.length > 4 ? 16 : 18;
    for (const b of s.bullets) {
      const lines = wrap(b, size, W - 160);
      page.drawCircle({ x: 72, y: y + size / 3, size: 3, color: accent });
      for (const l of lines) {
        page.drawText(l, { x: 88, y, size, font: regular, color: ink });
        y -= size * 1.35;
      }
      y -= size * 0.6;
    }
  });

  mkdirSync("public/sample", { recursive: true });
  writeFileSync("public/sample/intro-to-data-structures.pdf", await pdf.save());
  console.log(`Wrote public/sample/intro-to-data-structures.pdf (${slides.length} slides)`);
}

main();
