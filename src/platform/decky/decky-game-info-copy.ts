import type { NativeSteamLocale } from "./native-localization";

type Copy = readonly [string, string, string, string];
const text: Record<string, Partial<Record<NativeSteamLocale, Copy>>> = {
  Q3024823: {
    de: ["Action-Rollenspiel", "Der Abschluss der Reihe The Legacy of Goku erzählt die Buu-Saga aus der Vogelperspektive.",
      "Sieben Jahre nach den Cell-Spielen treffen sich Goku und seine Freunde beim großen Turnier. Babidi will mit der Energie der Kämpfer Majin Buu erwecken.",
      "Wechsle zwischen fünf Kämpfern, verteile Attributpunkte und kombiniere Verwandlungen mit Spezialtechniken im Echtzeitkampf."],
    es: ["Rol de acción", "La última entrega de The Legacy of Goku adapta la saga de Buu con una perspectiva cenital.",
      "Siete años después de los Juegos de Cell, Goku y sus amigos se reúnen en un torneo. Babidi intenta despertar a Majin Buu con la energía de los luchadores.",
      "Alterna entre cinco personajes, reparte puntos de atributo y combina transformaciones y ataques especiales en tiempo real."],
    pl: ["RPG akcji", "Finał serii The Legacy of Goku przedstawia sagę Buu z perspektywy z góry.",
      "Siedem lat po turnieju Cella Goku spotyka przyjaciół na zawodach sztuk walki. Czarodziej Babidi zbiera energię wojowników, by obudzić Majin Buu.",
      "Przełączaj się między pięcioma wojownikami, rozdzielaj punkty cech i łącz przemiany z atakami specjalnymi w walce w czasie rzeczywistym."],
    ru: ["Ролевая игра с элементами экшена", "Финальная часть серии The Legacy of Goku пересказывает сагу о Буу в формате игры с видом сверху.",
      "Спустя семь лет после Игр Селла Гоку встречает друзей на турнире. Колдун Бабиди собирает энергию бойцов, чтобы пробудить Маджина Буу.",
      "Переключайтесь между пятью бойцами, распределяйте очки характеристик и сочетайте превращения с особыми приёмами в бою в реальном времени."],
  },
  Q60029557: {
    de: ["Echtzeitstrategie", "StarCraft und die Erweiterung Brood War auf einer Nintendo-64-Cartridge.",
      "Im Koprulu-Sektor geraten terranische Kolonien zwischen den Zerg-Schwarm und die Protoss. Die Kampagnen zeigen den Konflikt aus allen drei Perspektiven.",
      "Baue Basen, sammle Rohstoffe und kommandiere Armeen mit dem N64-Controller. Das Expansion Pak ermöglicht Partien zu zweit am geteilten Bildschirm."],
    es: ["Estrategia en tiempo real", "StarCraft y su expansión Brood War en un cartucho de Nintendo 64.",
      "En el sector Koprulu, las colonias terran quedan atrapadas entre el enjambre zerg y los protoss. Las campañas muestran las tres caras del conflicto.",
      "Construye bases, reúne recursos y dirige ejércitos con el mando de Nintendo 64. El Expansion Pak permite jugar a pantalla dividida."],
    pl: ["Strategia czasu rzeczywistego", "StarCraft i dodatek Brood War na jednym kartridżu Nintendo 64.",
      "W sektorze Koprulu kolonie Terran znajdują się między rojem Zergów a Protossami. Kampanie ukazują konflikt z perspektywy każdej z trzech ras.",
      "Buduj bazy, zbieraj surowce i dowódź armiami za pomocą kontrolera Nintendo 64. Expansion Pak pozwala grać we dwójkę na podzielonym ekranie."],
    ru: ["Стратегия в реальном времени", "StarCraft и дополнение Brood War на одном картридже Nintendo 64.",
      "В секторе Копрулу колонии терранов оказываются между роем зергов и протоссами. Кампании показывают конфликт с точки зрения каждой из трёх рас.",
      "Стройте базы, добывайте ресурсы и командуйте армиями с помощью контроллера Nintendo 64. Expansion Pak позволяет играть вдвоём на разделённом экране."],
  },
};

export function localizedGameCopy(id: string | undefined, locale: NativeSteamLocale) {
  const copy = id && text[id]?.[locale];
  if (!copy) return undefined;
  const [genre, description, story, gameplay] = copy;
  return { genre, description, story, gameplay };
}
