import type { NativeSteamLocale } from "./native-localization";

const labels = {
  en: ["Rivals", "Chasing you", "Next up", "Tied", "Head-to-head", "Trophy case", "This week", "You",
    "Challenges", "No matching games yet", "Follow to compare games", "Pin a trophy", "Remove pin", "Completion",
    "Achievement", "Up to 3 trophies", "at 10 XP each", "to tie", "No trophies yet", "Back", "All", "Only you", "Only them", "Both", "More", "No unlocks here", "Shared sets", "Games", "Pin", "Previous", "Open a game to sync its set.", "Choose a slot"],
  de: ["Rivalen","Holt auf","Vor dir","Gleichstand","Direktvergleich","Vitrine","Diese Woche","Du",
    "Aufgaben","Keine passenden Spiele","Zum Vergleichen folgen","Trophäe anheften","Entfernen","Abschluss",
    "Erfolg","Bis zu 3 Trophäen","je 10 XP","zum Gleichstand","Noch keine Trophäen","Zurück","Alle","Nur du","Nur Gegenüber","Beide","Weiter","Keine Erfolge hier","Gemeinsame Sets","Spiele","Anheften","Zurück","Öffne ein Spiel zum Abgleichen.","Platz wählen"],
  es: ["Rivales","Te persigue","Por delante","Empate","Cara a cara","Vitrina","Esta semana","Tú",
    "Retos","Sin juegos en común","Sigue para comparar juegos","Fijar trofeo","Quitar","Juego completado",
    "Logro","Hasta 3 trofeos","a 10 XP cada uno","para empatar","Sin trofeos aún","Volver","Todos","Solo tú","Solo rival","Ambos","Más","Sin logros aquí","Sets en común","Juegos","Fijar","Anterior","Abre el juego para sincronizarlo.","Elige un espacio"],
  pl: ["Rywale","Goni cię","Przed tobą","Remis","Pojedynek","Gablota","Ten tydzień","Ty",
    "Wyzwania","Brak wspólnych gier","Obserwuj, aby porównać gry","Przypnij trofeum","Odepnij","Ukończenie",
    "Osiągnięcie","Do 3 trofeów","po 10 XP","do remisu","Brak trofeów","Wróć","Wszystkie","Tylko ty","Tylko rywal","Oboje","Dalej","Brak osiągnięć","Wspólne zestawy","Gry","Przypnij","Wstecz","Otwórz grę, aby ją zsynchronizować.","Wybierz miejsce"],
  ru: ["Соперники","Догоняет","Впереди","Ничья","Сравнение","Витрина","На этой неделе","Вы",
    "Задания","Нет общих игр","Подпишитесь для сравнения","Закрепить трофей","Убрать","Пройдено",
    "Достижение","До 3 трофеев","по 10 XP","до ничьей","Пока нет трофеев","Назад","Все","Только вы","Только соперник","Оба","Далее","Нет достижений","Общие наборы","Игры","Закрепить","Назад","Откройте игру для синхронизации.","Выберите место"],
} as const satisfies Record<NativeSteamLocale, readonly string[]>;

export function playerLabels(locale: NativeSteamLocale) {
  const [rivals, chasing, ahead, tied, duel, caseTitle, week, you, goals, empty, follow, pin, unpin, completion,
    achievement, capacity, each, tie, noPins, back, all, mine, theirs, both, more, none, shared, games, save,
    previous, open, slot] = labels[locale];
  return {rivals, chasing, ahead, tied, duel, caseTitle, week, you, goals, empty, follow, pin, unpin, completion,
    achievement, capacity, each, tie, noPins, back, all, mine, theirs, both, more, none, shared, games, save, previous, open, slot};
}
