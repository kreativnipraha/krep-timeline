/* Nastavení aplikace. Zde nejsou žádná data, jen adresa zdroje a popisky.
   Veškeré milníky se načítají za běhu z Google Sheets. */
window.KREP_TIMELINE_CONFIG = {
  /* Adresa CSV listu MILNIKY:
     Google Sheets → Soubor → Sdílet → Publikovat na webu → list MILNIKY → CSV → Publikovat.
     Vložte odkaz, který končí na  /pub?gid=...&single=true&output=csv  */
  DATA_URL: "https://docs.google.com/spreadsheets/d/e/2PACX-1vQ4o0oJqqGVM-SkHWCtfh82ZMy2m_i43-Cj0HAvrpPkQdwCN0SbonuHaiQI-WkcH-HtLZbAqAWOF8EM/pub?gid=1001&single=true&output=csv",

  /* Záloha: kopie CSV na tomto webu (pro Power BI, kde Google blokuje CORS). Obnovuje ji .github/workflows/sync-data.yml */
  FALLBACK_URL: "data/milniky.csv",

  /* Kam vede tlačítko „Více informací“, pokud milník nemá vlastní ODKAZ: stránka projektu podle linie. */
  LINE_URLS: {
    ZIDLE: "https://www.kreativnipraha.eu/cs/projekty/verejny-prostor/prazske-zidle-a-stolky",
    PLACKY: "https://www.kreativnipraha.eu/cs/projekty/verejny-prostor/prazske-placky",
    MISTO: "https://www.kreativnipraha.eu/cs/projekty/verejny-prostor/to-je-moje-misto"
  },

  /* Záložní popisky linií. Máte-li v listu sloupec LINIE_NAZEV, použije se ten
     a tuto tabulku není nutné upravovat. */
  /* true = pod názvem milníku zobrazit řádek „linie · datum“ (zatím vypnuto, údaje jsou v detailu po rozkliknutí) */
  SHOW_SUBLINE: false,
  LINE_LABELS: {
    ZIDLE: "Židle a stolky",
    PLACKY: "Plácky",
    KOMPAS: "Kompas",
    KONFERENCE: "Konference",
    GALERIE: "Galerie",
    MISTO: "Tohle je moje místo",
    VLTAVA: "Vltava"
  }
};
