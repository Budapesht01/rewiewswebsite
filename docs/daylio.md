# Импорт Daylio в MEMORIA

Импорт принимает CSV в UTF-8 до 8 МиБ. Заголовок должен точно совпадать со строкой ниже.

```csv
full_date,date,weekday,time,mood,activities,note_title,note
```

[Документация daylio-csv-parser](https://github.com/MichaelCurrin/daylio-csv-parser/blob/master/docs/csv-format.md) подтверждает восемь полей и разделитель активностей `|`. [Obsidian-Daylio-Parser](https://github.com/DeutscheGabanna/Obsidian-Daylio-Parser#expected-csv-format) описывает ISO-дату и AM/PM. [Пример формата для Diarium](https://forum.diariumapp.com/d/5718-csv-format-and-process-for-import-to-diarium) показывает 24-часовой вариант. [Описание стандартной шкалы Daylio](https://github.com/jaysri-eng/daylio-backup#two-facts-about-the-format) определяет порядок настроений. Это сторонние описания. Совместимость проверена на синтетических строках, без личных дневников.

- Дата берётся из full_date, время местное, ЧЧ:ММ или Ч:ММ AM/PM. Текстовые дата и день недели нужны для проверки наличия полей. Их локализация не влияет на результат.
- Уровни MEMORIA от 1 до 5 соответствуют awful, bad, meh, good, rad. Нестандартные названия, другой заголовок, столбец scales и повреждённые строки отклоняют весь файл. Файлы .daylio и медиа не поддерживаются.
- Заголовок и текст объединяются в заметку через пустую строку. Активности попадают в группу Daylio. Импорт ничего не заменяет. При повторном импорте пропускаются совпадения даты, времени, уровня, заметки и набора активностей у записей без отметки важности, эмоций и медиа. Учитывается количество одинаковых строк. После редактирования возможен повтор, поскольку CSV не содержит идентификаторов.
- Запуск проверки из корня проекта под Node 24 — `node tests/memoria-daylio.mjs`.
