/* Public catalogue labels for the personal chronology. Never read or expose private shelf records here. */
(() => {
  "use strict";
  if (Object.hasOwn(globalThis, "archiveBookTitles")) return;
  const titles = Object.freeze({
    L001: "Моби Дик, или Белый Кит",
    L002: "Франкенштейн",
    L003: "Гордость и предубеждение",
    L004: "Превращение",
    L005: "Алиса в Стране чудес",
    L006: "Приключения Шерлока Холмса",
    L007: "Машина времени",
    L008: "Дракула",
    L009: "Джейн Эйр",
    L010: "Грозовой перевал",
    L011: "Преступление и наказание",
    L012: "Анна Каренина",
    L013: "Портрет Дориана Грея",
    L014: "Странная история доктора Джекила и мистера Хайда"
  });
  Object.defineProperty(globalThis, "archiveBookTitles", { value: titles });
})();
