/**
 * Lectures for scripts/eval.ts, written for this project (no copyrighted
 * material). Each lists the facts a good deck must cover and the admin details
 * that must never reach a card.
 */
import type { Slide } from "../slides-pdf";

export interface EvalLecture {
  id: string;
  title: string;
  slides: Slide[];
  /**
   * What /api/vision would say about a diagram slide, by slide number. Written
   * by hand: the eval measures card writing, not how well diagrams are read.
   */
  diagrams?: Record<number, string>;
  /** Covered when a single card matches every pattern. */
  expected: { name: string; match: RegExp[] }[];
  /** Any card matching one of these leaked admin content. */
  admin: RegExp[];
}

const definitions: EvalLecture = {
  id: "definitions",
  title: "Cell Membranes and Transport",
  slides: [
    { title: "Cell Membranes and Transport", subtitle: "Lecture 2" },
    { title: "Learning Outcomes", bullets: ["Describe the structure of the cell membrane", "Compare passive and active transport", "Predict how cells behave in different solutions"] },
    { title: "The Cell Membrane", bullets: ["The cell membrane is a thin, selectively permeable barrier that surrounds the cell.", "Selectively permeable means it lets some substances through but not others.", "The fluid mosaic model describes the membrane as proteins floating in a moving layer of lipids."] },
    { title: "Phospholipids", bullets: ["A phospholipid has a hydrophilic (water-loving) phosphate head and two hydrophobic (water-fearing) fatty acid tails.", "In water, phospholipids form a bilayer with the heads facing out and the tails facing in.", "Cholesterol sits between phospholipids and keeps the membrane stable when the temperature changes."] },
    { title: "Membrane Proteins", bullets: ["Integral proteins pass right through the bilayer; peripheral proteins sit on its surface.", "Channel proteins form pores for specific ions. Carrier proteins change shape to move a molecule across.", "Glycoproteins carry sugar chains and let cells recognise each other."] },
    { title: "Diffusion", bullets: ["Diffusion is the net movement of particles from a region of higher concentration to a region of lower concentration.", "It is passive: it needs no energy from ATP.", "Diffusion is faster with a steeper gradient, a higher temperature or a larger surface area."] },
    { title: "Osmosis", bullets: ["Osmosis is the net movement of water across a selectively permeable membrane from higher to lower water potential.", "In a hypotonic solution an animal cell gains water and may burst (lysis).", "In a hypertonic solution an animal cell loses water and shrinks (crenation).", "Reminder: the osmosis lab report is worth 15% and is due in Week 6."] },
    { title: "Facilitated Diffusion", bullets: ["Facilitated diffusion moves large or charged particles down their concentration gradient through channel or carrier proteins.", "It is passive, but it slows to a maximum rate when all the proteins are busy (saturation)."] },
    { title: "Active Transport", bullets: ["Active transport moves substances against their concentration gradient using energy from ATP.", "The sodium-potassium pump moves 3 sodium ions out and 2 potassium ions in for each ATP used."] },
    { title: "Bulk Transport", bullets: ["Endocytosis brings large materials into the cell by folding the membrane inwards to form a vesicle.", "Exocytosis releases materials when a vesicle fuses with the membrane.", "Phagocytosis is endocytosis of solid particles; pinocytosis is endocytosis of fluid."] },
    { title: "Lecturer", bullets: ["Dr. Example Person", "Email: example.person@example.edu", "Consultation hours: Monday 10-12, Room C-04-11"] },
  ],
  expected: [
    { name: "Selective permeability", match: [/selectively permeable|selective permeability/i] },
    { name: "Fluid mosaic model", match: [/fluid mosaic/i, /protein/i] },
    { name: "Phospholipid structure", match: [/phospholipid/i, /hydrophilic|water-loving/i, /hydrophobic|water-fearing/i] },
    { name: "Role of cholesterol", match: [/cholesterol/i, /stab|temperature/i] },
    { name: "Integral and peripheral proteins", match: [/integral/i] },
    { name: "Channel and carrier proteins", match: [/channel|carrier/i, /pore|ion|shape/i] },
    { name: "Glycoproteins", match: [/glycoprotein/i] },
    { name: "Diffusion", match: [/diffusion/i, /concentration/i] },
    { name: "Osmosis", match: [/osmosis/i, /water/i] },
    { name: "Hypotonic solution", match: [/hypotonic/i] },
    { name: "Hypertonic solution", match: [/hypertonic/i] },
    { name: "Facilitated diffusion", match: [/facilitated/i, /protein/i] },
    { name: "Active transport", match: [/active transport/i, /ATP|energy/i] },
    { name: "Sodium-potassium pump", match: [/sodium/i, /potassium/i] },
    { name: "Endocytosis", match: [/endocytosis/i] },
    { name: "Exocytosis", match: [/exocytosis/i] },
  ],
  admin: [/example person/i, /@/, /consultation/i, /room c/i, /\b15\s?%/, /lab report/i, /week 6/i],
};

const maths: EvalLecture = {
  id: "maths",
  title: "Probability and Statistics Formulas",
  slides: [
    { title: "Probability and Statistics Formulas", subtitle: "Lecture 5" },
    { title: "Agenda", bullets: ["Averages and spread", "Probability rules", "Bayes' theorem", "Binomial and normal distributions", "Questions at the end"] },
    { title: "Mean and Median", bullets: ["Mean: x-bar = (x1 + x2 + ... + xn) / n.", "The median is the middle value once the data is sorted; for an even n, average the two middle values.", "The median is less affected by outliers than the mean."] },
    { title: "Variance and Standard Deviation", bullets: ["Population variance = sum of (x - mean)² / n.", "Sample variance divides by n - 1 instead of n (Bessel's correction), because using the sample mean underestimates the spread.", "Standard deviation = square root of the variance, in the same units as the data."] },
    { title: "Probability Rules", bullets: ["Complement rule: P(not A) = 1 - P(A).", "Addition rule: P(A or B) = P(A) + P(B) - P(A and B).", "Mutually exclusive events cannot happen together, so P(A and B) = 0."] },
    { title: "Conditional Probability", bullets: ["P(A | B) = P(A and B) / P(B), provided P(B) > 0.", "A and B are independent when P(A and B) = P(A) × P(B), which means P(A | B) = P(A)."] },
    { title: "Bayes' Theorem", bullets: ["P(A | B) = P(B | A) × P(A) / P(B).", "It turns a prior probability P(A) into a posterior probability P(A | B) once evidence B is seen.", "Example: a rare disease can still be unlikely after a positive test, because the prior is so small."] },
    { title: "Expected Value", bullets: ["For a discrete variable, E(X) = sum of x × P(X = x).", "Linearity: E(aX + b) = a E(X) + b.", "Variance rule: Var(aX + b) = a² Var(X). Adding a constant does not change the spread."] },
    { title: "Binomial Distribution", bullets: ["Use it for a fixed number n of independent trials, each with the same success probability p.", "P(X = k) = C(n, k) × p^k × (1 - p)^(n - k).", "Mean = np and variance = np(1 - p).", "This topic is 20% of the midterm test in Block E, Level 3."] },
    { title: "Normal Distribution", bullets: ["A z-score counts standard deviations from the mean: z = (x - mean) / standard deviation.", "About 68% of values lie within 1 standard deviation of the mean, 95% within 2 and 99.7% within 3."] },
    { title: "Standard Error", bullets: ["Standard error of the mean = standard deviation / square root of n.", "Quadrupling the sample size halves the standard error.", "Central limit theorem: for large n, the sample mean is approximately normal whatever the shape of the population."] },
    { title: "Assessment", bullets: ["Weekly quizzes 10%", "Midterm test 30% (Week 8)", "Final exam 60%"] },
  ],
  expected: [
    { name: "Median and outliers", match: [/median/i] },
    { name: "Population variance", match: [/variance/i, /mean/i, /\/\s?n|divid|average/i] },
    { name: "Sample variance uses n - 1", match: [/sample|bessel/i, /n\s?[-−–]\s?1/i] },
    { name: "Standard deviation", match: [/standard deviation/i, /square root|sqrt|√/i] },
    { name: "Complement rule", match: [/complement/i] },
    { name: "Addition rule", match: [/addition rule|P\(A (or|∪) B\)/i] },
    { name: "Mutually exclusive events", match: [/mutually exclusive/i] },
    { name: "Conditional probability", match: [/conditional|P\(A\s?\|\s?B\)/i, /P\(A (and|∩) B\)/i] },
    { name: "Independence", match: [/independen/i, /P\(A\)/i] },
    { name: "Bayes' theorem", match: [/bayes/i] },
    { name: "Expected value", match: [/expected value|E\(X\)/i] },
    { name: "Variance of aX + b", match: [/Var\(aX/i] },
    { name: "Binomial formula", match: [/binomial/i, /p\^k|C\(n, ?k\)|\bnp\b/i] },
    { name: "Z-score", match: [/z-score|\bz\s?=/i] },
    { name: "68-95-99.7 rule", match: [/68/, /95/] },
    { name: "Standard error", match: [/standard error/i] },
    { name: "Central limit theorem", match: [/central limit/i] },
  ],
  admin: [/midterm/i, /quiz/i, /\b[12346]0\s?% of/i, /block e/i, /week 8/i, /final exam/i],
};

const diagrams: EvalLecture = {
  id: "diagrams",
  title: "How the Internet Moves Data",
  slides: [
    { title: "How the Internet Moves Data", subtitle: "Lecture 4" },
    { title: "Outline", bullets: ["Layers", "Encapsulation", "TCP connections", "DNS lookups", "Routers, switches and NAT"] },
    { title: "The TCP/IP Layers", boxes: ["Application", "Transport", "Internet", "Link"] },
    { title: "Encapsulation", boxes: ["Data", "Segment", "Packet", "Frame"] },
    { title: "TCP Three-Way Handshake", boxes: ["SYN", "SYN-ACK", "ACK"] },
    { title: "TCP vs UDP", bullets: ["TCP is connection-oriented: it guarantees delivery and order by using acknowledgements and retransmission.", "UDP is connectionless: it has less overhead but no delivery guarantee, so it suits live video and games."] },
    { title: "DNS Lookup", boxes: ["Browser", "Resolver", "Root", "TLD server", "Authoritative"] },
    { title: "Switch or Router?", boxes: ["PC", "Switch", "Router", "Internet"] },
    { title: "Network Address Translation", boxes: ["192.168.0.5", "NAT router", "203.0.113.7"] },
    { title: "Congestion Window", boxes: ["Slow start", "Threshold", "Congestion avoidance"] },
    { title: "Client-Server and Peer-to-Peer", boxes: ["Client", "Server", "Peer", "Peer"] },
    { title: "Questions?", subtitle: "Thank you" },
  ],
  diagrams: {
    3: "Four stacked layers. Application (HTTP, DNS) serves programs. Transport (TCP, UDP) delivers data between processes using port numbers. Internet (IP) routes packets between networks using IP addresses. Link (Ethernet, Wi-Fi) moves frames across one physical link using MAC addresses.",
    4: "Each layer wraps the data from the layer above with its own header. Application data becomes a segment at the transport layer, a packet at the internet layer and a frame at the link layer. The receiver removes the headers in reverse order.",
    5: "Three messages between client and server. The client sends SYN with its sequence number. The server replies SYN-ACK, acknowledging it and sending its own sequence number. The client sends ACK and the connection is established.",
    7: "The browser asks a recursive resolver for a domain's IP address. The resolver asks a root server, which points to the top-level domain (TLD) server, which points to the authoritative name server, which returns the IP address. The resolver caches the answer for its time to live (TTL).",
    8: "A switch connects devices inside one local network and forwards frames using MAC addresses. A router connects different networks and forwards packets using IP addresses.",
    9: "A NAT router lets many private addresses share one public address. It rewrites the source address and port of outgoing packets and keeps a translation table so that replies reach the right device.",
    10: "Graph of congestion window against time. During slow start the window doubles every round trip until it reaches the threshold. In congestion avoidance it then grows by one segment per round trip. After a timeout the window drops back to one segment.",
    11: "Two layouts side by side. In client-server, every client requests data from one central server. In peer-to-peer, each device acts as both client and server, so there is no single point of failure.",
  },
  expected: [
    { name: "Transport layer", match: [/transport/i, /port|TCP|process/i] },
    { name: "Internet layer", match: [/internet layer/i] },
    { name: "Link layer", match: [/link layer|\blink\b/i, /frame|MAC|physical/i] },
    { name: "Encapsulation", match: [/encapsulation/i, /header/i] },
    { name: "Segment, packet, frame", match: [/segment/i, /packet/i, /frame/i] },
    { name: "Three-way handshake", match: [/SYN-ACK/i] },
    { name: "TCP vs UDP", match: [/TCP/, /UDP/] },
    { name: "DNS resolution order", match: [/root/i, /TLD|top-level/i, /authoritative/i] },
    { name: "DNS caching", match: [/cach|TTL|time to live/i] },
    { name: "Switch", match: [/switch/i, /MAC|local/i] },
    { name: "Router", match: [/router/i, /IP address|different networks|between networks/i] },
    { name: "NAT", match: [/NAT\b|network address translation/i, /private|public/i] },
    { name: "Slow start", match: [/slow start/i, /doubl|exponential/i] },
    { name: "Congestion avoidance", match: [/congestion avoidance/i] },
    { name: "Peer-to-peer", match: [/peer-to-peer|P2P/i] },
  ],
  admin: [/lecture 4/i, /thank you/i, /outline/i, /any questions/i],
};

export const lectures: EvalLecture[] = [definitions, maths, diagrams];
