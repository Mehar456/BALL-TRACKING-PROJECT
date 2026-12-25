/**
 * Latest India (IND) vs Australia (AUS) squads.
 *
 * Sources (cross-checked Dec 2026):
 *  - IND vs AUS ODI series (Oct–Nov 2025, BCCI / Cricket Australia announcements)
 *  - IND Test core under Shubman Gill (c) & Rishabh Pant (vc) (2025–26 WTC cycle)
 *  - AUS Test core under Pat Cummins (c) (2025–26 WTC cycle)
 */

export const TEAMS = {
  IND: {
    code: 'IND',
    name: 'India',
    shortName: 'IND',
    primaryHex: 0x1a56db,     // Iconic royal blue ODI jersey
    secondaryHex: 0xff6b00,   // Saffron/orange trim
    helmetHex: 0x0f2d7a,
    padHex: 0xf1f5f9,
    cssPrimary: '#2563eb',
    cssAccent: '#ff7a18',
    flagEmoji: '🇮🇳',
  },
  AUS: {
    code: 'AUS',
    name: 'Australia',
    shortName: 'AUS',
    primaryHex: 0xeab308,     // Iconic canary gold ODI jersey
    secondaryHex: 0x15803d,   // Baggy green trim
    helmetHex: 0x14532d,
    padHex: 0xfef9c3,
    cssPrimary: '#facc15',
    cssAccent: '#16a34a',
    flagEmoji: '🇦🇺',
  },
};

export const FORMAT_SQUADS = {
  ODI: {
    label: 'ODI (Latest Oct–Nov 2025 Series)',
    IND: {
      captain: 'Shubman Gill',
      keeper: 'KL Rahul',
      batters: [
        { name: 'Shubman Gill', num: 77, role: 'C · Batter', hand: 'R' },
        { name: 'Rohit Sharma', num: 45, role: 'Opener', hand: 'R' },
        { name: 'Virat Kohli', num: 18, role: 'Batter', hand: 'R' },
        { name: 'Shreyas Iyer', num: 96, role: 'VC · Batter', hand: 'R' },
        { name: 'KL Rahul', num: 1, role: 'WK · Batter', hand: 'R' },
        { name: 'Yashasvi Jaiswal', num: 64, role: 'Opener', hand: 'L' },
        { name: 'Nitish Kumar Reddy', num: 48, role: 'All-Rounder', hand: 'R', bowlType: 'medium' },
        { name: 'Axar Patel', num: 20, role: 'All-Rounder', hand: 'L', bowlType: 'off-spin' },
        { name: 'Washington Sundar', num: 5, role: 'All-Rounder', hand: 'L', bowlType: 'off-spin' },
        { name: 'Dhruv Jurel', num: 21, role: 'WK · Batter', hand: 'R' },
      ],
      bowlers: [
        { name: 'Mohammed Siraj', num: 73, style: 'fast', speed: 141, swing: 0.45, spin: 80, hand: 'R', label: 'Right-Arm Fast' },
        { name: 'Arshdeep Singh', num: 2, style: 'fast', speed: 137, swing: -0.55, spin: 70, hand: 'L', label: 'Left-Arm Fast' },
        { name: 'Prasidh Krishna', num: 24, style: 'fast', speed: 143, swing: 0.25, spin: 90, hand: 'R', label: 'Right-Arm Fast' },
        { name: 'Harshit Rana', num: 22, style: 'fast', speed: 142, swing: 0.35, spin: 85, hand: 'R', label: 'Right-Arm Fast' },
        { name: 'Nitish Kumar Reddy', num: 48, style: 'medium', speed: 129, swing: 0.40, spin: 120, hand: 'R', label: 'Right-Arm Medium' },
        { name: 'Kuldeep Yadav', num: 23, style: 'leg-spin', speed: 86, swing: 0.05, spin: 2150, hand: 'L', label: 'Left-Arm Wrist Spin' },
        { name: 'Washington Sundar', num: 5, style: 'off-spin', speed: 91, swing: 0.0, spin: 1650, hand: 'R', label: 'Right-Arm Off-Spin' },
        { name: 'Axar Patel', num: 20, style: 'off-spin', speed: 93, swing: 0.0, spin: 1550, hand: 'L', label: 'Left-Arm Orthodox' },
      ],
      fielders: [
        'Rohit Sharma', 'Virat Kohli', 'Shubman Gill', 'Shreyas Iyer',
        'Yashasvi Jaiswal', 'Axar Patel', 'Washington Sundar',
        'Nitish Kumar Reddy', 'Arshdeep Singh',
      ],
    },
    AUS: {
      captain: 'Mitchell Marsh',
      keeper: 'Alex Carey',
      batters: [
        { name: 'Travis Head', num: 62, role: 'Opener', hand: 'L' },
        { name: 'Mitchell Marsh', num: 8, role: 'C · All-Rounder', hand: 'R', bowlType: 'medium' },
        { name: 'Marnus Labuschagne', num: 33, role: 'Batter', hand: 'R', bowlType: 'leg-spin' },
        { name: 'Matt Renshaw', num: 72, role: 'Batter', hand: 'L' },
        { name: 'Cameron Green', num: 42, role: 'All-Rounder', hand: 'R', bowlType: 'medium' },
        { name: 'Alex Carey', num: 4, role: 'WK · Batter', hand: 'L' },
        { name: 'Josh Inglis', num: 48, role: 'WK · Batter', hand: 'R' },
        { name: 'Matthew Short', num: 19, role: 'All-Rounder', hand: 'R', bowlType: 'off-spin' },
        { name: 'Cooper Connolly', num: 25, role: 'All-Rounder', hand: 'L', bowlType: 'off-spin' },
        { name: 'Mitchell Owen', num: 14, role: 'All-Rounder', hand: 'R' },
      ],
      bowlers: [
        { name: 'Mitchell Starc', num: 56, style: 'fast', speed: 146, swing: -0.65, spin: 90, hand: 'L', label: 'Left-Arm Express' },
        { name: 'Josh Hazlewood', num: 38, style: 'fast', speed: 138, swing: 0.45, spin: 100, hand: 'R', label: 'Right-Arm Fast' },
        { name: 'Nathan Ellis', num: 12, style: 'medium', speed: 133, swing: 0.30, spin: 180, hand: 'R', label: 'Right-Arm Fast-Med' },
        { name: 'Xavier Bartlett', num: 17, style: 'medium', speed: 135, swing: 0.55, spin: 100, hand: 'R', label: 'Right-Arm Swing' },
        { name: 'Ben Dwarshuis', num: 82, style: 'fast', speed: 136, swing: -0.40, spin: 80, hand: 'L', label: 'Left-Arm Fast-Med' },
        { name: 'Adam Zampa', num: 88, style: 'leg-spin', speed: 89, swing: 0.0, spin: 2250, hand: 'R', label: 'Right-Arm Leg-Spin' },
        { name: 'Matthew Kuhnemann', num: 50, style: 'off-spin', speed: 88, swing: 0.0, spin: 1800, hand: 'L', label: 'Left-Arm Orthodox' },
        { name: 'Matthew Short', num: 19, style: 'off-spin', speed: 90, swing: 0.0, spin: 1450, hand: 'R', label: 'Right-Arm Off-Spin' },
      ],
      fielders: [
        'Mitchell Marsh', 'Travis Head', 'Marnus Labuschagne', 'Cameron Green',
        'Josh Inglis', 'Matthew Short', 'Cooper Connolly',
        'Matt Renshaw', 'Josh Hazlewood',
      ],
    },
  },
  TEST: {
    label: 'Test (2025–26 WTC Core)',
    IND: {
      captain: 'Shubman Gill',
      keeper: 'Rishabh Pant',
      batters: [
        { name: 'Yashasvi Jaiswal', num: 64, role: 'Opener', hand: 'L' },
        { name: 'KL Rahul', num: 1, role: 'Opener', hand: 'R' },
        { name: 'Shubman Gill', num: 77, role: 'C · Batter', hand: 'R' },
        { name: 'Sai Sudharsan', num: 66, role: 'Batter', hand: 'L' },
        { name: 'Rishabh Pant', num: 17, role: 'VC · WK', hand: 'L' },
        { name: 'Karun Nair', num: 69, role: 'Batter', hand: 'R' },
        { name: 'Abhimanyu Easwaran', num: 27, role: 'Batter', hand: 'R' },
        { name: 'Dhruv Jurel', num: 21, role: 'WK · Batter', hand: 'R' },
        { name: 'Nitish Kumar Reddy', num: 48, role: 'All-Rounder', hand: 'R' },
        { name: 'Ravindra Jadeja', num: 8, role: 'All-Rounder', hand: 'L' },
      ],
      bowlers: [
        { name: 'Jasprit Bumrah', num: 93, style: 'fast', speed: 144, swing: 0.50, spin: 110, hand: 'R', label: 'Right-Arm Express' },
        { name: 'Mohammed Siraj', num: 73, style: 'fast', speed: 140, swing: 0.45, spin: 90, hand: 'R', label: 'Right-Arm Fast' },
        { name: 'Prasidh Krishna', num: 24, style: 'fast', speed: 143, swing: 0.25, spin: 95, hand: 'R', label: 'Right-Arm Fast' },
        { name: 'Akash Deep', num: 49, style: 'fast', speed: 138, swing: 0.40, spin: 90, hand: 'R', label: 'Right-Arm Seam' },
        { name: 'Arshdeep Singh', num: 2, style: 'fast', speed: 136, swing: -0.55, spin: 80, hand: 'L', label: 'Left-Arm Swing' },
        { name: 'Shardul Thakur', num: 54, style: 'medium', speed: 132, swing: 0.50, spin: 120, hand: 'R', label: 'Right-Arm Medium' },
        { name: 'Ravindra Jadeja', num: 8, style: 'off-spin', speed: 94, swing: 0.0, spin: 1950, hand: 'L', label: 'Left-Arm Orthodox' },
        { name: 'Kuldeep Yadav', num: 23, style: 'leg-spin', speed: 85, swing: 0.0, spin: 2300, hand: 'L', label: 'Left-Arm Wrist Spin' },
        { name: 'Washington Sundar', num: 5, style: 'off-spin', speed: 91, swing: 0.0, spin: 1750, hand: 'R', label: 'Right-Arm Off-Spin' },
      ],
      fielders: [
        'Shubman Gill', 'Yashasvi Jaiswal', 'KL Rahul', 'Sai Sudharsan',
        'Karun Nair', 'Ravindra Jadeja', 'Washington Sundar',
        'Nitish Kumar Reddy', 'Mohammed Siraj',
      ],
    },
    AUS: {
      captain: 'Pat Cummins',
      keeper: 'Alex Carey',
      batters: [
        { name: 'Travis Head', num: 62, role: 'Opener', hand: 'L' },
        { name: 'Matt Renshaw', num: 72, role: 'Opener', hand: 'L' },
        { name: 'Jack Clayton', num: 29, role: 'Batter', hand: 'L' },
        { name: 'Steve Smith', num: 49, role: 'Batter', hand: 'R' },
        { name: 'Cameron Green', num: 42, role: 'All-Rounder', hand: 'R' },
        { name: 'Josh Inglis', num: 48, role: 'Batter', hand: 'R' },
        { name: 'Alex Carey', num: 4, role: 'WK · Batter', hand: 'L' },
        { name: 'Jake Weatherald', num: 15, role: 'Batter', hand: 'L' },
        { name: 'Sam Konstas', num: 71, role: 'Batter', hand: 'R' },
      ],
      bowlers: [
        { name: 'Pat Cummins', num: 30, style: 'fast', speed: 141, swing: 0.35, spin: 120, hand: 'R', label: 'C · Right-Arm Fast' },
        { name: 'Mitchell Starc', num: 56, style: 'fast', speed: 146, swing: -0.65, spin: 90, hand: 'L', label: 'Left-Arm Express' },
        { name: 'Josh Hazlewood', num: 38, style: 'fast', speed: 138, swing: 0.45, spin: 100, hand: 'R', label: 'Right-Arm Seam' },
        { name: 'Scott Boland', num: 19, style: 'medium', speed: 134, swing: 0.35, spin: 110, hand: 'R', label: 'Right-Arm Seam' },
        { name: 'Michael Neser', num: 20, style: 'medium', speed: 131, swing: 0.55, spin: 105, hand: 'R', label: 'Right-Arm Swing' },
        { name: 'Corey Rocchiccioli', num: 61, style: 'off-spin', speed: 88, swing: 0.0, spin: 2100, hand: 'R', label: 'Right-Arm Off-Spin' },
        { name: 'Todd Murphy', num: 36, style: 'off-spin', speed: 89, swing: 0.0, spin: 2050, hand: 'R', label: 'Right-Arm Off-Spin' },
        { name: 'Mitchell Swepson', num: 9, style: 'leg-spin', speed: 86, swing: 0.0, spin: 2200, hand: 'R', label: 'Right-Arm Leg-Spin' },
      ],
      fielders: [
        'Steve Smith', 'Travis Head', 'Matt Renshaw', 'Cameron Green',
        'Jack Clayton', 'Josh Inglis', 'Sam Konstas',
        'Scott Boland', 'Mitchell Starc',
      ],
    },
  },
};
