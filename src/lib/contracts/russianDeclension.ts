/**
 * Склонение русских ФИО, должностей и оснований полномочий по падежам.
 * Используется в шаблонах договоров на клиенте и сервере.
 */

export type RussianCase =
  | "nominative"
  | "genitive"
  | "dative"
  | "accusative"
  | "instrumental"
  | "prepositional";

export type RussianGender = "male" | "female" | "auto";

const MALE_INVARIANT_SURNAME_SUFFIXES = [
  "о",
  "е",
  "и",
  "у",
  "ю",
  "э",
  "ых",
  "их",
  "ово",
  "аго",
  "яго",
  "ко",
  "енко",
];

const FEMALE_FIRST_NAME_EXCEPTIONS_INVARIANT = new Set([
  "нинель",
  "адель",
  "лилит",
  "мари",
  "алис",
  "нелли",
]);

function preserveCase(source: string, transformed: string): string {
  if (!source) return transformed;
  if (source === source.toUpperCase() && source.length > 1) {
    return transformed.toUpperCase();
  }
  if (source[0] === source[0].toUpperCase()) {
    return transformed.charAt(0).toUpperCase() + transformed.slice(1);
  }
  return transformed;
}

export function detectGenderFromFio(fio: string, explicitGender?: string | null): "male" | "female" {
  const g = String(explicitGender || "").trim().toLowerCase();
  if (g.startsWith("ж") || g === "female" || g === "f") return "female";
  if (g.startsWith("м") || g === "male" || g === "m") return "male";

  const parts = String(fio || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 3) {
    const patronymic = parts[2].toLowerCase();
    if (/(вна|чна|шна)$/.test(patronymic)) return "female";
    if (/(вич|мич|тич|ьич)$/.test(patronymic)) return "male";
  }
  if (parts.length >= 2) {
    const first = parts[1].toLowerCase();
    if (/(а|я)$/.test(first) && !["никита", "илья", "кузьма", "фома", "лука", "савва", "данила"].includes(first)) {
      return "female";
    }
  }
  if (parts.length >= 1) {
    const sur = parts[0].toLowerCase();
    if (/(ова|ева|ёва|ина|ына|ая|яя)$/.test(sur)) return "female";
  }
  return "male";
}

function declineSinglePart(
  word: string,
  role: "surname" | "first" | "patronymic",
  gender: "male" | "female",
  targetCase: RussianCase
): string {
  if (!word || targetCase === "nominative") return word;
  const low = word.toLowerCase();

  // Двойные фамилии / имена через дефис
  if (word.includes("-")) {
    return word
      .split("-")
      .map((part) => declineSinglePart(part, role, gender, targetCase))
      .join("-");
  }

  // Несклоняемые фамилии и имена
  if (role === "surname") {
    for (const suf of MALE_INVARIANT_SURNAME_SUFFIXES) {
      if (low.endsWith(suf) && low.length > suf.length + 1) {
        return word;
      }
    }
    if (gender === "female") {
      // Женские фамилии на согласную (кроме адъективных на -ая/-яя и -ова/-ева/-ина) не склоняются
      if (!/(а|я)$/.test(low)) {
        return word;
      }
    }
  }

  if (role === "first" && gender === "female" && FEMALE_FIRST_NAME_EXCEPTIONS_INVARIANT.has(low)) {
    return word;
  }

  const pick = (forms: Record<Exclude<RussianCase, "nominative">, string>): string =>
    preserveCase(word, forms[targetCase]);

  // Отчества
  if (role === "patronymic") {
    if (gender === "male" && /(вич|ич)$/.test(low)) {
      const stem = word;
      return pick({
        genitive: `${stem}а`,
        dative: `${stem}у`,
        accusative: `${stem}а`,
        instrumental: `${stem}ем`,
        prepositional: `${stem}е`,
      });
    }
    if (gender === "female" && /(вна|чна|шна)$/.test(low)) {
      const stem = word.slice(0, -1);
      return pick({
        genitive: `${stem}ы`,
        dative: `${stem}е`,
        accusative: `${stem}у`,
        instrumental: `${stem}ой`,
        prepositional: `${stem}е`,
      });
    }
    return word;
  }

  // Фамилии
  if (role === "surname") {
    if (gender === "male") {
      // Прилагательные фамилии: -ский/-цкий/-ой/-ый/-ий
      if (/(ский|цкий)$/.test(low)) {
        const stem = word.slice(0, -2);
        return pick({
          genitive: `${stem}ого`,
          dative: `${stem}ому`,
          accusative: `${stem}ого`,
          instrumental: `${stem}им`,
          prepositional: `${stem}ом`,
        });
      }
      if (/(ый|ой)$/.test(low)) {
        const stem = word.slice(0, -2);
        return pick({
          genitive: `${stem}ого`,
          dative: `${stem}ому`,
          accusative: `${stem}ого`,
          instrumental: `${stem}ым`,
          prepositional: `${stem}ом`,
        });
      }
      if (/ий$/.test(low)) {
        const stem = word.slice(0, -2);
        return pick({
          genitive: `${stem}его`,
          dative: `${stem}ему`,
          accusative: `${stem}его`,
          instrumental: `${stem}им`,
          prepositional: `${stem}ем`,
        });
      }
      // -ов, -ев, -ёв, -ин, -ын
      if (/(ов|ев|ёв|ин|ын)$/.test(low)) {
        const stem = word;
        return pick({
          genitive: `${stem}а`,
          dative: `${stem}у`,
          accusative: `${stem}а`,
          instrumental: `${stem}ым`,
          prepositional: `${stem}е`,
        });
      }
      // Мужские фамилии на -а / -я (Кузьма, Забияка, Золя)
      if (/а$/.test(low)) {
        const stem = word.slice(0, -1);
        const sibilantOrVelar = /[гкхжшщч]$/.test(stem.toLowerCase());
        return pick({
          genitive: `${stem}${sibilantOrVelar ? "и" : "ы"}`,
          dative: `${stem}е`,
          accusative: `${stem}у`,
          instrumental: `${stem}ой`,
          prepositional: `${stem}е`,
        });
      }
      if (/я$/.test(low)) {
        const stem = word.slice(0, -1);
        return pick({
          genitive: `${stem}и`,
          dative: `${stem}е`,
          accusative: `${stem}ю`,
          instrumental: `${stem}ей`,
          prepositional: `${stem}е`,
        });
      }
      // Мужские на -ь (Король, Лебедь)
      if (/ь$/.test(low)) {
        const stem = word.slice(0, -1);
        return pick({
          genitive: `${stem}я`,
          dative: `${stem}ю`,
          accusative: `${stem}я`,
          instrumental: `${stem}ем`,
          prepositional: `${stem}е`,
        });
      }
      // Мужские на -й (Толстой уже выше, напр. Сергий/Чуй)
      if (/й$/.test(low)) {
        const stem = word.slice(0, -1);
        return pick({
          genitive: `${stem}я`,
          dative: `${stem}ю`,
          accusative: `${stem}я`,
          instrumental: `${stem}ем`,
          prepositional: `${stem}е`,
        });
      }
      // Прочие мужские фамилии на твёрдую согласную (Мельник, Шмидт, Волк)
      if (/[бвгджзклмнпрстфхцчшщ]$/.test(low)) {
        const stem = word;
        const inst = /[жшщчц]$/.test(low) ? `${stem}ем` : `${stem}ом`;
        return pick({
          genitive: `${stem}а`,
          dative: `${stem}у`,
          accusative: `${stem}а`,
          instrumental: inst,
          prepositional: `${stem}е`,
        });
      }
      return word;
    }

    // Женские фамилии
    if (/(ова|ева|ёва|ина|ына)$/.test(low)) {
      const stem = word.slice(0, -1);
      return pick({
        genitive: `${stem}ой`,
        dative: `${stem}ой`,
        accusative: `${stem}у`,
        instrumental: `${stem}ой`,
        prepositional: `${stem}ой`,
      });
    }
    if (/ая$/.test(low)) {
      const stem = word.slice(0, -2);
      return pick({
        genitive: `${stem}ой`,
        dative: `${stem}ой`,
        accusative: `${stem}ую`,
        instrumental: `${stem}ой`,
        prepositional: `${stem}ой`,
      });
    }
    if (/яя$/.test(low)) {
      const stem = word.slice(0, -2);
      return pick({
        genitive: `${stem}ей`,
        dative: `${stem}ей`,
        accusative: `${stem}юю`,
        instrumental: `${stem}ей`,
        prepositional: `${stem}ей`,
      });
    }
    if (/а$/.test(low)) {
      const stem = word.slice(0, -1);
      const sibilantOrVelar = /[гкхжшщч]$/.test(stem.toLowerCase());
      return pick({
        genitive: `${stem}${sibilantOrVelar ? "и" : "ы"}`,
        dative: `${stem}е`,
        accusative: `${stem}у`,
        instrumental: `${stem}ой`,
        prepositional: `${stem}е`,
      });
    }
    if (/я$/.test(low)) {
      const stem = word.slice(0, -1);
      return pick({
        genitive: `${stem}и`,
        dative: `${stem}е`,
        accusative: `${stem}ю`,
        instrumental: `${stem}ей`,
        prepositional: `${stem}е`,
      });
    }
    return word;
  }

  // Имена
  if (low === "павел") {
    return pick({ genitive: "павла", dative: "павлу", accusative: "павла", instrumental: "павлом", prepositional: "павле" });
  }
  if (low === "лёв" || low === "лев") {
    return pick({ genitive: "льва", dative: "льву", accusative: "льва", instrumental: "львом", prepositional: "льве" });
  }
  if (low === "пётр" || low === "петр") {
    return pick({ genitive: "петра", dative: "петру", accusative: "петра", instrumental: "петром", prepositional: "петре" });
  }

  if (/ия$/.test(low)) {
    const stem = word.slice(0, -1);
    return pick({
      genitive: `${stem}и`,
      dative: `${stem}и`,
      accusative: `${stem}ю`,
      instrumental: `${stem}ей`,
      prepositional: `${stem}и`,
    });
  }
  if (/ий$/.test(low)) {
    const stem = word.slice(0, -1);
    return pick({
      genitive: `${stem}я`,
      dative: `${stem}ю`,
      accusative: `${stem}я`,
      instrumental: `${stem}ем`,
      prepositional: `${stem}и`,
    });
  }
  if (/[йь]$/.test(low)) {
    const stem = word.slice(0, -1);
    if (gender === "female" && /ь$/.test(low)) {
      return pick({
        genitive: `${stem}и`,
        dative: `${stem}и`,
        accusative: `${word}`,
        instrumental: `${stem}ью`,
        prepositional: `${stem}и`,
      });
    }
    return pick({
      genitive: `${stem}я`,
      dative: `${stem}ю`,
      accusative: `${stem}я`,
      instrumental: `${stem}ем`,
      prepositional: `${stem}е`,
    });
  }
  if (/я$/.test(low)) {
    const stem = word.slice(0, -1);
    const sibilantOrVelar = /[гкхжшщч]$/.test(stem.toLowerCase());
    return pick({
      genitive: `${stem}и`,
      dative: `${stem}е`,
      accusative: `${stem}ю`,
      instrumental: `${stem}${sibilantOrVelar ? "ей" : "ей"}`,
      prepositional: `${stem}е`,
    });
  }
  if (/а$/.test(low)) {
    const stem = word.slice(0, -1);
    const sibilantOrVelar = /[гкхжшщч]$/.test(stem.toLowerCase());
    return pick({
      genitive: `${stem}${sibilantOrVelar ? "и" : "ы"}`,
      dative: `${stem}е`,
      accusative: `${stem}у`,
      instrumental: `${stem}ой`,
      prepositional: `${stem}е`,
    });
  }
  if (gender === "male" && /[бвгджзклмнпрстфхцчшщ]$/.test(low)) {
    const inst = /[жшщчц]$/.test(low) ? `${word}ем` : `${word}ом`;
    return pick({
      genitive: `${word}а`,
      dative: `${word}у`,
      accusative: `${word}а`,
      instrumental: inst,
      prepositional: `${word}е`,
    });
  }

  return word;
}

export function declineRussianFio(
  fullName: string,
  targetCase: RussianCase = "genitive",
  explicitGender?: string | null
): string {
  const clean = String(fullName || "").trim().replace(/\s+/g, " ");
  if (!clean) return "";
  if (targetCase === "nominative") return clean;

  const gender = detectGenderFromFio(clean, explicitGender);
  const parts = clean.split(" ");

  if (parts.length === 1) {
    return declineSinglePart(parts[0], "first", gender, targetCase);
  }
  if (parts.length === 2) {
    return [
      declineSinglePart(parts[0], "surname", gender, targetCase),
      declineSinglePart(parts[1], "first", gender, targetCase),
    ].join(" ");
  }

  return [
    declineSinglePart(parts[0], "surname", gender, targetCase),
    declineSinglePart(parts[1], "first", gender, targetCase),
    declineSinglePart(parts.slice(2).join(" "), "patronymic", gender, targetCase),
  ].join(" ");
}

export function formatShortFio(fullName: string): string {
  const parts = String(fullName || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return `${parts[0]} ${parts[1][0].toUpperCase()}.`;
  return `${parts[0]} ${parts[1][0].toUpperCase()}.${parts[2][0].toUpperCase()}.`;
}

export function declineRussianPosition(position: string, targetCase: RussianCase = "genitive"): string {
  const clean = String(position || "").trim();
  if (!clean || targetCase === "nominative") return clean;
  if (targetCase === "genitive") {
    const dict: Record<string, string> = {
      "генеральный директор": "Генерального директора",
      "директор": "Директора",
      "исполнительный директор": "Исполнительного директора",
      "коммерческий директор": "Коммерческого директора",
      "финансовый директор": "Финансового директора",
      "управляющий": "Управляющего",
      "руководитель": "Руководителя",
      "руководитель филиала": "Руководителя филиала",
      "руководитель представительства": "Руководителя представительства",
      "директор филиала": "Директора филиала",
      "руководитель отдела продаж": "Руководителя отдела продаж",
      "индивидуальный предприниматель": "Индивидуального предпринимателя",
      "президент": "Президента",
      "председатель": "Председателя",
      "председатель правления": "Председателя правления",
      "представитель": "Представителя",
      "представитель по доверенности": "Представителя по доверенности",
      "исполняющий обязанности директора": "Исполняющего обязанности директора",
      "исполняющий обязанности генерального директора": "Исполняющего обязанности генерального директора",
      "врио генерального директора": "ВРИО Генерального директора",
      "глава крестьянского (фермерского) хозяйства": "Главы крестьянского (фермерского) хозяйства",
      "главный врач": "Главного врача",
      "ректор": "Ректора",
    };
    const found = dict[clean.toLowerCase()];
    if (found) return preserveCase(clean, found);
  }
  return clean;
}

export function declineActingBasis(basis: string): string {
  const clean = String(basis || "").trim();
  if (!clean) return "Устава";
  const low = clean.toLowerCase();
  if (low === "устав") return "Устава";
  if (low.startsWith("доверенность")) return clean.replace(/^доверенность/i, "Доверенности");
  if (low.startsWith("свидетельство")) return clean.replace(/^свидетельство/i, "Свидетельства");
  if (low.startsWith("лист записи")) return clean.replace(/^лист записи/i, "Листа записи");
  if (low.startsWith("положение")) return clean.replace(/^положение/i, "Положения");
  if (low.startsWith("приказ")) return clean.replace(/^приказ/i, "Приказа");
  if (low.startsWith("справка")) return clean.replace(/^справка/i, "Справки");
  if (low.startsWith("уведомление")) return clean.replace(/^уведомление/i, "Уведомления");
  if (low.startsWith("патент")) return clean.replace(/^патент/i, "Патента");
  return clean;
}
