import type { NativeSteamLocale } from "./native-localization";

const english = {
  tab: "Sprint",
  title: "Weekend Unlock Sprint",
  goal: "Earn five achievements on any supported provider from Friday through Sunday (UTC).",
  progress: "Your unlocks",
  community: "Community unlocks",
  players: "Participants",
  finishers: "Finishers",
  badge: "Weekend Sprint finisher",
  earned: "You earned the profile badge.",
  ended: "Last sprint",
  active: "In progress",
  next: "Next sprint",
  unavailable: "Couldn’t load the Weekend Unlock Sprint.",
};

export const sprintLabels: Record<NativeSteamLocale, typeof english> = {
  en: english,
  de: {
    tab: "Sprint", title: "Wochenend-Sprint",
    goal: "Schalte von Freitag bis Sonntag (UTC) fünf Erfolge bei beliebigen unterstützten Anbietern frei.",
    progress: "Deine Erfolge", community: "Erfolge der Community", players: "Teilnehmende", finishers: "Abgeschlossen",
    badge: "Wochenend-Sprint geschafft", earned: "Du hast das Profilabzeichen verdient.",
    ended: "Letzter Sprint", active: "Läuft", next: "Nächster Sprint", unavailable: "Der Wochenend-Sprint konnte nicht geladen werden.",
  },
  es: {
    tab: "Sprint", title: "Sprint de logros del fin de semana",
    goal: "Consigue cinco logros en cualquier proveedor compatible entre el viernes y el domingo (UTC).",
    progress: "Tus logros", community: "Logros de la comunidad", players: "Participantes", finishers: "Lo completaron",
    badge: "Sprint de fin de semana completado", earned: "Has ganado la insignia de perfil.",
    ended: "Sprint anterior", active: "En curso", next: "Próximo sprint", unavailable: "No se pudo cargar el sprint de fin de semana.",
  },
  pl: {
    tab: "Sprint", title: "Weekendowy sprint osiągnięć",
    goal: "Zdobądź pięć osiągnięć u dowolnych obsługiwanych dostawców od piątku do niedzieli (UTC).",
    progress: "Twoje osiągnięcia", community: "Osiągnięcia społeczności", players: "Uczestnicy", finishers: "Ukończyli",
    badge: "Weekendowy sprint ukończony", earned: "Zdobywasz odznakę profilu.",
    ended: "Ostatni sprint", active: "W toku", next: "Następny sprint", unavailable: "Nie udało się wczytać weekendowego sprintu.",
  },
  ru: {
    tab: "Спринт", title: "Спринт достижений на выходных",
    goal: "Получите пять достижений у любых поддерживаемых поставщиков с пятницы по воскресенье (UTC).",
    progress: "Ваши достижения", community: "Достижения сообщества", players: "Участники", finishers: "Завершили",
    badge: "Спринт выходного дня пройден", earned: "Вы получили значок профиля.",
    ended: "Прошлый спринт", active: "Идёт", next: "Следующий спринт", unavailable: "Не удалось загрузить спринт выходного дня.",
  },
};
