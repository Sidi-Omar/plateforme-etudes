export const SIMULATION_NOTE = "simulation";
export const SIMULATION_FROM = "2026-09-19";
export const SIMULATION_UNTIL = "2026-10-23";
export const SIMULATION_ENROLL = "2026-09-01";
export const SIMULATION_PRIOR = "2026-09-18";
export const SIMULATION_SEED = 20261023;
export const MAX_EIGHTH = 480;
export const MAX_SIXTEENTH = MAX_EIGHTH * 2;

export type ProgressProfile = "strong" | "medium" | "weak";
export type Pace = 8 | 16;

export const GRADE_LABEL: Record<number, string> = {
  5: "Très bien",
  4: "Bien",
  3: "Plutôt bien",
  2: "Moyen",
  1: "À refaire",
};

const PROFILE_LABEL: Record<ProgressProfile, string> = {
  strong: "Avance bien",
  medium: "Avance moyennement",
  weak: "N'avance pas bien",
};

export type PlannedTeacher = {
  id: string;
  email: string;
  fullName: string;
  fullNameAr: string;
  phone: string;
};

export type PlannedGroup = {
  id: string;
  key: string;
  name: string;
  nameAr: string;
  level: string;
  teacherId: string;
  genderRestriction: "male" | "female" | "mixed";
  weekdays: number[];
  start: string;
  end: string;
};

export type PlannedGuardian = {
  id: string;
  fullName: string;
  fullNameAr: string;
  phone: string;
};

export type PlannedLearner = {
  id: string;
  fullName: string;
  fullNameAr: string;
  gender: "male" | "female";
  kind: "child" | "adult";
  birthDate: string;
  phone: string | null;
  pace: Pace;
  profile: ProgressProfile;
  startHizbs: number;
  guardianId: string | null;
  startingLevel: string;
};

export type PlannedMembership = {
  id: string;
  learnerId: string;
  groupId: string;
  joinedOn: string;
  leftOn: string | null;
};

export type PlannedSession = {
  id: string;
  groupId: string;
  date: string;
  teacherId: string;
};

export type PlannedAttendance = {
  sessionId: string;
  learnerId: string;
  status: "present" | "absent" | "late" | "excused";
};

export type PlannedEvaluation = {
  id: string;
  learnerId: string;
  sessionId: string | null;
  date: string;
  kind: "new" | "revision";
  denominator: Pace;
  start: number;
  end: number;
  gradeValue: number;
  comment: string | null;
  teacherId: string;
};

export type PlannedExam = {
  id: string;
  learnerId: string;
  date: string;
  minHizbs: number;
  gradeValue: number;
  comment: string | null;
  teacherId: string;
};

export type SimulationPlan = {
  from: string;
  until: string;
  teachers: PlannedTeacher[];
  guardians: PlannedGuardian[];
  groups: PlannedGroup[];
  learners: PlannedLearner[];
  memberships: PlannedMembership[];
  sessions: PlannedSession[];
  attendance: PlannedAttendance[];
  evaluations: PlannedEvaluation[];
  exams: PlannedExam[];
};

export type SimulationSummary = {
  sessions: number;
  recitations: number;
  examsPassed: number;
  examsFailed: number;
  eligible: number;
  byProfile: Record<ProgressProfile, { learners: number; recitations: number; grades: Record<string, number> }>;
};

type Name = { fr: string; ar: string; familyFr: string; familyAr: string };

const COMMENTS = [
  "حفظ متقن، يواصل.",
  "تردد قليل في الوسط.",
  "يُعاد بنفس المقطع.",
  "مراجعة مقبولة.",
];

function uid(bucket: number, n: number): string {
  return `${(0x71000000 + bucket).toString(16)}-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function eachDate(from: string, to: string): string[] {
  const dates: string[] = [];
  for (let cursor = from; cursor <= to; cursor = addDays(cursor, 1)) dates.push(cursor);
  return dates;
}

export function weekdayOf(iso: string): number {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function mulberry32(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return (mixed ^ (mixed >>> 14)) >>> 0;
  };
}

export function coveredHizbs(items: { kind: string; gradeValue: number; denominator: Pace; start: number; end: number }[]): number {
  const covered = new Set<number>();
  for (const item of items) {
    if (item.kind !== "new" || item.gradeValue <= 1) continue;
    const span = toSixteenths(item);
    for (let unit = span.start; unit <= span.end; unit += 1) covered.add(unit);
  }
  let count = 0;
  for (let hizb = 1; hizb <= 60; hizb += 1) {
    let full = true;
    for (let unit = (hizb - 1) * 16 + 1; unit <= hizb * 16; unit += 1) {
      if (!covered.has(unit)) {
        full = false;
        break;
      }
    }
    if (full) count += 1;
  }
  return count;
}

function reachedMin(count: number) {
  let min = 0;
  for (const bound of [0, 5, 10, 15]) if (bound <= count) min = bound;
  return min;
}

export function toSixteenths(portion: { denominator: Pace; start: number; end: number }) {
  const factor = 16 / portion.denominator;
  return { start: (portion.start - 1) * factor + 1, end: portion.end * factor };
}

function fromSixteenths(start: number, end: number, pace: Pace): { denominator: Pace; start: number; end: number } {
  const width = 16 / pace;
  const aligned = (start - 1) % width === 0 && end % width === 0 && end - start + 1 === width;
  if (!aligned) return { denominator: 16, start, end };
  return { denominator: pace, start: (start - 1) / width + 1, end: end / width };
}

function hizbSpan(hizb: number) {
  return { denominator: 8 as Pace, start: (hizb - 1) * 8 + 1, end: hizb * 8 };
}

function profilesFor(count: number, extraStrong: boolean): ProgressProfile[] {
  const strong = Math.round(count * 0.4) + (extraStrong ? 1 : 0);
  const medium = Math.round(count * 0.35) - (extraStrong ? 1 : 0);
  const weak = count - strong - medium;
  return [
    ...Array<ProgressProfile>(strong).fill("strong"),
    ...Array<ProgressProfile>(medium).fill("medium"),
    ...Array<ProgressProfile>(weak).fill("weak"),
  ];
}

function startHizbs(profile: ProgressProfile, index: number): number {
  if (profile === "strong") return [0, 2, 6, 12][index % 4];
  if (profile === "medium") return [0, 2, 6][index % 3];
  return [0, 2][index % 2];
}

function paceOf(profile: ProgressProfile, index: number): Pace {
  if (profile === "strong") return index % 2 === 0 ? 16 : 8;
  if (profile === "medium") return index % 5 === 0 ? 16 : 8;
  return 8;
}

function attendanceOf(profile: ProgressProfile, roll: number): PlannedAttendance["status"] {
  const band = roll % 100;
  if (profile === "strong") {
    if (band < 95) return "present";
    if (band < 98) return "late";
    return "excused";
  }
  if (profile === "medium") {
    if (band < 75) return "present";
    if (band < 82) return "late";
    if (band < 90) return "excused";
    return "absent";
  }
  if (band < 50) return "present";
  if (band < 58) return "late";
  if (band < 75) return "excused";
  return "absent";
}

function didRecite(profile: ProgressProfile, roll: number): boolean {
  const band = roll % 100;
  if (profile === "strong") return band < 95;
  if (profile === "medium") return band < 72;
  return band < 45;
}

function gradeValue(profile: ProgressProfile, roll: number): number {
  const band = roll % 100;
  if (profile === "strong") return band < 60 ? 5 : 4;
  if (profile === "medium") {
    if (band < 40) return 4;
    if (band < 75) return 3;
    return 2;
  }
  return band < 70 ? 1 : 2;
}

function validates(value: number): boolean {
  return value > 1;
}

type RosterSpec = {
  key: string;
  gender: "male" | "female";
  kind: "child" | "adult";
  count: number;
  moveTo?: string;
  moveOn?: string;
};

export function buildSimulationPlan(): SimulationPlan {
  const roll = mulberry32(SIMULATION_SEED);
  const next = { teacher: 0, guardian: 0, learner: 0, group: 0, membership: 0, session: 0, evaluation: 0, exam: 0 };
  const take = (bucket: keyof typeof next) => {
    next[bucket] += 1;
    const index = { teacher: 0, guardian: 1, learner: 2, group: 3, membership: 4, session: 5, evaluation: 6, exam: 7 }[bucket];
    return uid(index, next[bucket]);
  };

  const teachers: PlannedTeacher[] = [
    ["Youssef El Amrani", "يوسف العمراني", "sim.youssef@demo.local", "0611001001"],
    ["Fatima-Zahra Bennani", "فاطمة الزهراء بناني", "sim.fatimazahra@demo.local", "0611001002"],
    ["Omar Tazi", "عمر التازي", "sim.omar@demo.local", "0611001003"],
    ["Khadija Cherkaoui", "خديجة الشرقاوي", "sim.khadija@demo.local", "0611001004"],
    ["Hassan El Fassi", "حسن الفاسي", "sim.hassan@demo.local", "0611001005"],
  ].map(([fullName, fullNameAr, email, phone]) => ({
    id: take("teacher"),
    fullName,
    fullNameAr,
    email,
    phone,
  }));
  const [youssef, fatima, omar, khadija, hassan] = teachers;

  const groupSpecs: (Omit<PlannedGroup, "id" | "teacherId"> & { teacher: PlannedTeacher })[] = [
    { key: "fajr", name: "Enfants Al-Fajr", nameAr: "أطفال الفجر", level: "Enfants", teacher: youssef, genderRestriction: "male", weekdays: [0, 1, 3], start: "17:00", end: "18:30" },
    { key: "nour", name: "Enfants An-Nour", nameAr: "أطفال النور", level: "Enfants", teacher: hassan, genderRestriction: "male", weekdays: [0, 2, 4], start: "17:00", end: "18:30" },
    { key: "yasmin", name: "Filles Al-Yasmin", nameAr: "فتيات الياسمين", level: "Enfants", teacher: fatima, genderRestriction: "female", weekdays: [0, 1, 3], start: "17:00", end: "18:30" },
    { key: "zitoun", name: "Filles Az-Zitoun", nameAr: "فتيات الزيتون", level: "Enfants", teacher: khadija, genderRestriction: "female", weekdays: [2, 4, 6], start: "17:00", end: "18:30" },
    { key: "men", name: "Hommes adultes", nameAr: "حلقة الرجال", level: "Adultes", teacher: omar, genderRestriction: "male", weekdays: [0, 2, 4], start: "19:30", end: "21:00" },
    { key: "women", name: "Femmes adultes", nameAr: "حلقة النساء", level: "Adultes", teacher: fatima, genderRestriction: "female", weekdays: [1, 3], start: "19:30", end: "21:00" },
    { key: "mixed", name: "Adultes mixtes", nameAr: "حلقة الكبار المختلطة", level: "Adultes", teacher: youssef, genderRestriction: "mixed", weekdays: [6, 0], start: "19:30", end: "21:00" },
    { key: "friday", name: "Week-end", nameAr: "حلقة الجمعة", level: "Week-end", teacher: hassan, genderRestriction: "mixed", weekdays: [5, 6], start: "09:30", end: "11:30" },
  ];
  const groups: PlannedGroup[] = groupSpecs.map(({ teacher, ...spec }) => ({
    ...spec,
    id: take("group"),
    teacherId: teacher.id,
  }));
  const groupByKey = new Map(groups.map((group) => [group.key, group]));

  const boys: Name[] = pair(
    ["Adam", "Ayoub", "Ilyas", "Hamza", "Zakaria", "Soufiane", "Anas", "Bilal", "Tariq", "Hicham", "Redouane", "Karim", "Nabil", "Walid", "Yassine", "Mehdi", "Ismail", "Ayman"],
    ["آدم", "أيوب", "إلياس", "حمزة", "زكريا", "سفيان", "أنس", "بلال", "طارق", "هشام", "رضوان", "كريم", "نبيل", "وليد", "ياسين", "مهدي", "إسماعيل", "أيمن"],
    ["Bennani", "Tazi", "El Fassi", "Cherkaoui", "Amrani", "Idrissi", "Alaoui", "Kettani", "Sqalli", "Berrada", "Lahlou", "Mikou", "Zniber", "Filali", "Slaoui", "Chraibi", "Bennis", "Guessous"],
    ["بناني", "التازي", "الفاسي", "الشرقاوي", "العمراني", "الإدريسي", "العلوي", "الكتاني", "الصقلي", "برادة", "لحلو", "ميكو", "زنيبر", "الفلالي", "السلاوي", "الشريبي", "بنيس", "الكسوس"],
  );

  const girls: Name[] = pair(
    ["Maryam", "Salma", "Imane", "Nada", "Hiba", "Layla", "Asmae", "Zineb", "Hafsa", "Amina", "Sara", "Douae", "Rim", "Lina", "Jana", "Nour", "Houda"],
    ["مريم", "سلمى", "إيمان", "ندى", "هبة", "ليلى", "أسماء", "زينب", "حفصة", "آمنة", "سارة", "دعاء", "ريم", "لينا", "جنى", "نور", "هدى"],
    ["Bennani", "Tazi", "El Fassi", "Cherkaoui", "Amrani", "Idrissi", "Alaoui", "Kettani", "Sqalli", "Berrada", "Lahlou", "Zniber", "Filali", "Slaoui", "Chraibi", "Bennis", "Guessous"],
    ["بناني", "التازي", "الفاسي", "الشرقاوي", "العمراني", "الإدريسي", "العلوي", "الكتاني", "الصقلي", "برادة", "لحلو", "زنيبر", "الفلالي", "السلاوي", "الشريبي", "بنيس", "الكسوس"],
  );

  const men: Name[] = pair(
    ["Abdellah", "Mohamed", "Rachid", "Mustapha", "Said", "Ibrahim", "Hamid", "Miloud", "Driss", "Jamal", "Abdelaziz", "Larbi", "Mokhtar"],
    ["عبد الله", "محمد", "رشيد", "مصطفى", "سعيد", "إبراهيم", "حميد", "ميلود", "إدريس", "جمال", "عبد العزيز", "العربي", "مختار"],
    ["Ouazzani", "Skalli", "Benkirane", "El Yazidi", "Hassani", "Qadiri", "Rifi", "Jabri", "Naciri", "Bahraoui", "Ghazi", "Touzani", "Madani"],
    ["الوزاني", "الصقلي", "بنكران", "اليزيدي", "الحسني", "القادري", "الريفي", "الجابري", "الناصري", "البحراوي", "غازي", "التوزاني", "المدني"],
  );

  const women: Name[] = pair(
    ["Nuzha", "Halima", "Latifa", "Naima", "Zohour", "Malika", "Ruqayya", "Aicha", "Hanan", "Souad", "Bouchra", "Nadia"],
    ["نزهة", "حليمة", "لطيفة", "نعيمة", "زهور", "مليكة", "رقية", "عائشة", "حنان", "سعاد", "بشرى", "نادية"],
    ["Ouazzani", "Skalli", "Benkirane", "El Yazidi", "Hassani", "Qadiri", "Rifi", "Jabri", "Naciri", "Bahraoui", "Ghazi", "Touzani"],
    ["الوزاني", "الصقلي", "بنكران", "اليزيدي", "الحسني", "القادري", "الريفي", "الجابري", "الناصري", "البحراوي", "غازي", "التوزاني"],
  );

  const rosters: RosterSpec[] = [
    { key: "fajr", gender: "male", kind: "child", count: 8, moveTo: "nour", moveOn: "2026-10-04" },
    { key: "nour", gender: "male", kind: "child", count: 8 },
    { key: "yasmin", gender: "female", kind: "child", count: 8, moveTo: "zitoun", moveOn: "2026-10-06" },
    { key: "zitoun", gender: "female", kind: "child", count: 8 },
    { key: "men", gender: "male", kind: "adult", count: 9, moveTo: "mixed", moveOn: "2026-10-10" },
    { key: "women", gender: "female", kind: "adult", count: 8 },
    { key: "mixed", gender: "male", kind: "adult", count: 4 },
    { key: "mixed", gender: "female", kind: "adult", count: 4 },
    { key: "friday", gender: "male", kind: "child", count: 2 },
    { key: "friday", gender: "female", kind: "child", count: 1 },
  ];

  const pools: Record<string, Name[]> = { malechild: [...boys], femalechild: [...girls], maleadult: [...men], femaleadult: [...women] };
  const profileCount: Record<ProgressProfile, number> = { strong: 0, medium: 0, weak: 0 };
  const guardians: PlannedGuardian[] = [];
  const learners: PlannedLearner[] = [];
  const memberships: PlannedMembership[] = [];
  let childAge = 0;
  let adultAge = 0;

  for (const roster of rosters) {
    const home = groupByKey.get(roster.key);
    if (!home) throw new Error("groupe inconnu");
    const profiles = profilesFor(roster.count, roster.key === "fajr");
    for (let index = 0; index < roster.count; index += 1) {
      const profile = profiles[index];
      const pool = pools[`${roster.gender}${roster.kind}`];
      const name = pool.shift();
      if (!name || !profile) throw new Error("réservoir de noms épuisé");
      const profileIndex = profileCount[profile];
      profileCount[profile] += 1;
      const learned = startHizbs(profile, profileIndex);
      const learnerId = take("learner");
      const guardianId = roster.kind === "child" ? take("guardian") : null;
      const age = roster.kind === "child" ? 6 + (childAge % 9) : 24 + (adultAge % 20);
      if (roster.kind === "child") childAge += 1;
      else adultAge += 1;
      const birthDate = roster.kind === "child" ? `${2026 - age}-04-15` : `${2026 - age}-06-01`;
      if (guardianId) {
        const parentFr = roster.gender === "male" ? (index % 2 === 0 ? "Hassan" : "Rachid") : index % 2 === 0 ? "Aicha" : "Naima";
        const parentAr = roster.gender === "male" ? (index % 2 === 0 ? "حسن" : "رشيد") : index % 2 === 0 ? "عائشة" : "نعيمة";
        guardians.push({
          id: guardianId,
          fullName: `${parentFr} ${name.familyFr}`,
          fullNameAr: `${parentAr} ${name.familyAr}`,
          phone: `062200${String(guardians.length + 1).padStart(4, "0")}`,
        });
      }
      learners.push({
        id: learnerId,
        fullName: `${name.fr} ${name.familyFr}`,
        fullNameAr: `${name.ar} ${name.familyAr}`,
        gender: roster.gender,
        kind: roster.kind,
        birthDate,
        phone: roster.kind === "adult" ? `063300${String(learners.length + 1).padStart(4, "0")}` : null,
        pace: paceOf(profile, profileIndex),
        profile,
        startHizbs: learned,
        guardianId,
        startingLevel: learned
          ? `${PROFILE_LABEL[profile]} · ${learned} hizbs déjà validés`
          : PROFILE_LABEL[profile],
      });
      const moved = index === 0 && roster.moveTo && roster.moveOn;
      const destination = moved ? groupByKey.get(roster.moveTo!) : undefined;
      if (moved && !destination) throw new Error("destination inconnue");
      memberships.push({
        id: take("membership"),
        learnerId,
        groupId: home.id,
        joinedOn: SIMULATION_ENROLL,
        leftOn: moved ? roster.moveOn! : null,
      });
      if (moved && destination) {
        memberships.push({
          id: take("membership"),
          learnerId,
          groupId: destination.id,
          joinedOn: roster.moveOn!,
          leftOn: null,
        });
      }
    }
  }

  const learnerById = new Map(learners.map((learner) => [learner.id, learner]));
  const sessions: PlannedSession[] = [];
  const attendance: PlannedAttendance[] = [];
  const evaluations: PlannedEvaluation[] = [];
  const cursor = new Map<string, number>();
  const recitedCount = new Map<string, number>();

  for (const learner of learners) {
    cursor.set(learner.id, learner.startHizbs * 16 + 1);
    recitedCount.set(learner.id, 0);
    if (learner.startHizbs > 0) {
      const portion = { denominator: 8 as Pace, start: 1, end: learner.startHizbs * 8 };
      const home = memberships.find((item) => item.learnerId === learner.id && item.joinedOn === SIMULATION_ENROLL);
      const teacherId = groups.find((group) => group.id === home?.groupId)?.teacherId ?? teachers[0].id;
      evaluations.push({
        id: take("evaluation"),
        learnerId: learner.id,
        sessionId: null,
        date: SIMULATION_PRIOR,
        kind: "new",
        ...portion,
        gradeValue: 5,
        comment: null,
        teacherId,
      });
    }
  }

  for (const group of groups) {
    for (const date of eachDate(SIMULATION_FROM, SIMULATION_UNTIL)) {
      if (!group.weekdays.includes(weekdayOf(date))) continue;
      const sessionId = take("session");
      sessions.push({ id: sessionId, groupId: group.id, date, teacherId: group.teacherId });
      const present = memberships.filter(
        (item) => item.groupId === group.id && item.joinedOn <= date && (item.leftOn === null || item.leftOn > date),
      );
      for (const membership of present) {
        const learner = learnerById.get(membership.learnerId);
        if (!learner) continue;
        const status = attendanceOf(learner.profile, roll());
        attendance.push({ sessionId, learnerId: learner.id, status });
        if (status !== "present" && status !== "late") continue;
        if (!didRecite(learner.profile, roll())) continue;
        const soFar = recitedCount.get(learner.id) ?? 0;
        const position = cursor.get(learner.id) ?? 1;
        const completed = Math.floor((position - 1) / 16);
        const revise = completed > 0 && soFar > 0 && ((learner.profile === "strong" && soFar % 4 === 3) || (learner.profile === "medium" && soFar % 8 === 7) || (learner.profile === "weak" && soFar % 12 === 11));
        recitedCount.set(learner.id, soFar + 1);
        const comment = roll() % 8 === 0 ? COMMENTS[roll() % COMMENTS.length] : null;
        if (revise) {
          const width = learner.profile === "strong" ? Math.min(2, completed) : 1;
          for (let hizb = completed - width + 1; hizb <= completed; hizb += 1) {
            const portion = hizbSpan(hizb);
            evaluations.push({
              id: take("evaluation"),
              learnerId: learner.id,
              sessionId,
              date,
              kind: "revision",
              ...portion,
              gradeValue: learner.profile === "weak" ? 2 : gradeValue(learner.profile, roll()),
              comment,
              teacherId: group.teacherId,
            });
          }
          continue;
        }
        const width = learner.pace === 16 ? 1 : 2;
        if (position + width - 1 > MAX_SIXTEENTH) continue;
        const portion = fromSixteenths(position, position + width - 1, learner.pace);
        const value = gradeValue(learner.profile, roll());
        evaluations.push({
          id: take("evaluation"),
          learnerId: learner.id,
          sessionId,
          date,
          kind: "new",
          ...portion,
          gradeValue: value,
          comment,
          teacherId: group.teacherId,
        });
        if (validates(value)) cursor.set(learner.id, position + width);
      }
    }
  }

  const weakForAlert = new Set(
    learners.filter((learner, index) => learner.profile === "weak" && index % 4 === 0).map((learner) => learner.id),
  );
  const marksByLearner = new Map<string, PlannedAttendance[]>();
  for (const mark of attendance) {
    if (!weakForAlert.has(mark.learnerId)) continue;
    const list = marksByLearner.get(mark.learnerId) ?? [];
    list.push(mark);
    marksByLearner.set(mark.learnerId, list);
  }
  for (const marks of marksByLearner.values()) {
    for (const mark of marks.slice(-3)) mark.status = "absent";
  }

  const exams: PlannedExam[] = [];
  learners.forEach((learner, index) => {
    const mode = index % 4;
    if (mode === 2) return;
    const home = memberships.find((item) => item.learnerId === learner.id && item.leftOn === null);
    const teacherId = groups.find((group) => group.id === home?.groupId)?.teacherId ?? teachers[0].id;
    exams.push({
      id: take("exam"),
      learnerId: learner.id,
      date: SIMULATION_UNTIL,
      minHizbs: reachedMin(coveredHizbs(evaluations.filter((item) => item.learnerId === learner.id))),
      gradeValue: mode === 1 ? 2 : mode === 0 ? 5 : 4,
      comment: mode === 1 ? "À reprendre." : null,
      teacherId,
    });
  });

  return {
    from: SIMULATION_FROM,
    until: SIMULATION_UNTIL,
    teachers,
    guardians,
    groups,
    learners,
    memberships,
    sessions,
    attendance,
    evaluations,
    exams,
  };
}

function pair(firstFr: string[], firstAr: string[], familyFr: string[], familyAr: string[]): Name[] {
  return firstFr.map((fr, index) => ({
    fr,
    ar: firstAr[index],
    familyFr: familyFr[index],
    familyAr: familyAr[index],
  }));
}

export function summarize(plan: SimulationPlan): SimulationSummary {
  const byProfile: SimulationSummary["byProfile"] = {
    strong: { learners: 0, recitations: 0, grades: {} },
    medium: { learners: 0, recitations: 0, grades: {} },
    weak: { learners: 0, recitations: 0, grades: {} },
  };
  const profiles = new Map(plan.learners.map((learner) => [learner.id, learner.profile]));
  for (const learner of plan.learners) byProfile[learner.profile].learners += 1;
  for (const evaluation of plan.evaluations) {
    const profile = profiles.get(evaluation.learnerId);
    if (!profile) continue;
    const bucket = byProfile[profile];
    bucket.recitations += 1;
    const label = GRADE_LABEL[evaluation.gradeValue];
    bucket.grades[label] = (bucket.grades[label] ?? 0) + 1;
  }
  let examsPassed = 0;
  let examsFailed = 0;
  for (const exam of plan.exams) {
    if (exam.gradeValue >= 4) examsPassed += 1;
    else examsFailed += 1;
  }
  let eligible = 0;
  for (const learner of plan.learners) {
    const min = reachedMin(coveredHizbs(plan.evaluations.filter((item) => item.learnerId === learner.id)));
    const passed = plan.exams.some(
      (exam) => exam.learnerId === learner.id && exam.minHizbs >= min && exam.gradeValue >= 4,
    );
    if (!passed) eligible += 1;
  }
  return {
    sessions: plan.sessions.length,
    recitations: plan.evaluations.length,
    examsPassed,
    examsFailed,
    eligible,
    byProfile,
  };
}

export function formatSummary(summary: SimulationSummary): string {
  const lines = [
    `Séances : ${summary.sessions}`,
    `Récitations : ${summary.recitations}`,
    `Examens réussis : ${summary.examsPassed}`,
    `Examens non réussis : ${summary.examsFailed}`,
    `Apprenants éligibles à l'examen de leur palier : ${summary.eligible}`,
  ];
  const labels: Record<ProgressProfile, string> = {
    strong: "Avance bien",
    medium: "Avance moyennement",
    weak: "N'avance pas bien",
  };
  for (const profile of ["strong", "medium", "weak"] as const) {
    const bucket = summary.byProfile[profile];
    const grades = Object.entries(bucket.grades)
      .map(([label, count]) => `${label} ${count}`)
      .join(", ");
    lines.push(`${labels[profile]} : ${bucket.learners} apprenants, ${bucket.recitations} récitations, notes ${grades}`);
  }
  return lines.join("\n");
}
