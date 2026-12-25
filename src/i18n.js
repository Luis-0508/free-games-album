// Interface texts. Inlined into the page like model.js, so it must not import anything.
// Keep both languages complete; test/album.test.js compares their keys.
export const TEXTS = {
  de: {
    library: 'Bibliothek', history: 'Verlauf', views: 'Ansichten', yourGames: 'Deine Spiele', search: 'Spiel suchen', allStores: 'Alle Stores',
    games: n => `${n} ${n === 1 ? 'Spiel' : 'Spiele'}`, saved: sum => `${sum} gespart`, unknownPrice: 'Preis unbekannt', unpriced: n => `${n} ohne Preis`,
    discount: '−100 %', listPrice: 'Listenpreis', paid: 'bezahlt', pictured: title => `Im Bild: ${title}`,
    sort: 'Sortieren', byDate: 'Zuletzt abgeholt', byPrice: 'Höchster Listenpreis', byTitle: 'Titel A bis Z',
    allGames: 'Alle Spiele', found: games => `${games} gefunden`, notFound: 'Kein Spiel gefunden', notFoundHint: 'In deiner Bibliothek passt nichts zu Suche und Store.', reset: 'Suche und Filter zurücksetzen',
    none: 'Noch keine Spiele', noneHint: 'Sobald free-games-claimer das erste Spiel abholt, erscheint es nach dem nächsten Lauf hier.',
    giveaways: 'Gratis bei Epic Games', freeUntil: when => `Jetzt gratis, bis ${when}`, freeFrom: when => `Ab ${when}`,
    total: 'Insgesamt', claimed: 'Abgeholt', store: 'Store', platform: 'Plattform', developer: 'Entwickler', genre: 'Genre', viewAt: store => `Bei ${store} ansehen`, sameDay: 'Am selben Tag abgeholt',
    project: 'Ein Projekt von OpenLuis.', claimerBefore: 'Die Spiele holt', claimerAfter: 'von Ralf Vogler ab.', updated: when => `Stand: ${when}.`,
    notes: 'Gespart heißt: regulärer Listenpreis im Store, als das Spiel dazukam. Kein Angebot von Epic Games, GOG oder Amazon; Bilder und Namen gehören ihren Inhabern.',
  },
  en: {
    library: 'Library', history: 'History', views: 'Views', yourGames: 'Your games', search: 'Search games', allStores: 'All stores',
    games: n => `${n} ${n === 1 ? 'game' : 'games'}`, saved: sum => `${sum} saved`, unknownPrice: 'Price unknown', unpriced: n => `${n} without price`,
    discount: '−100%', listPrice: 'List price', paid: 'paid', pictured: title => `Pictured: ${title}`,
    sort: 'Sort', byDate: 'Recently claimed', byPrice: 'Highest list price', byTitle: 'Title A to Z',
    allGames: 'All games', found: games => `${games} found`, notFound: 'No game found', notFoundHint: 'Nothing in your library matches the search and store.', reset: 'Reset search and filter',
    none: 'No games yet', noneHint: 'Once free-games-claimer claims the first game, it appears here after the next build.',
    giveaways: 'Free on Epic Games', freeUntil: when => `Free now, until ${when}`, freeFrom: when => `From ${when}`,
    total: 'In total', claimed: 'Claimed', store: 'Store', platform: 'Platform', developer: 'Developer', genre: 'Genre', viewAt: store => `View on ${store}`, sameDay: 'Claimed on the same day',
    project: 'A project by OpenLuis.', claimerBefore: 'Games are claimed by', claimerAfter: 'by Ralf Vogler.', updated: when => `Updated ${when}.`,
    notes: 'Saved means the regular list price in the store when the game was added. Not affiliated with Epic Games, GOG or Amazon; pictures and names belong to their owners.',
  },
};
