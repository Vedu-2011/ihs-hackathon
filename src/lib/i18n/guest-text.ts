// Every word a guest sees, in English and Spanish. `es` is typed as `GuestText`, so a missing
// key fails the type check, and guest-text.test.ts fails on it too.
// The restaurant's own text (its name, its menu) is not in here: it shows as written.

import { formatMinutes as minutes, formatRange, type WaitRange } from "@/lib/estimate";
import { formatAgo, MAX_PARTY_SIZE, MIN_PARTY_SIZE, NAME_MAX_LENGTH } from "@/lib/party";
import { MAX_ITEM_QTY, MAX_LINE_ITEMS } from "@/lib/preorder";
import type { MenuGroup } from "@/lib/restaurants";
import type { Language } from "./language";

type Range = Pick<WaitRange, "low" | "high" | "tableFree">;

const en = {
  pageTitle: { join: "Join the line", status: "Your spot in line", privacy: "Privacy" },
  joinLine: "Join the line",
  tryAgain: "Try again",
  sampleNote: "Sample line at a made-up restaurant.",
  partyOf: (n: number) => `Party of ${n}`,
  // The same words in the middle of a line: "Alex, party of 4".
  partyOfInline: (n: number) => `party of ${n}`,
  waitRange: (range: Range) => (range.tableFree ? "A table is free now" : formatRange(range)),

  notFound: {
    title: "Restaurant not found",
    message: "We couldn't find a waitlist at this link. Check the QR code or ask the host.",
  },

  join: {
    intro: "We'll update this page when your table is ready.",
    nameLabel: "Your name",
    namePlaceholder: "e.g. Alex",
    sizeLabel: "Party size",
    joiningAs: "Joining as a",
    currentWait: (range: Range) => (range.tableFree ? "A table is free now" : `Current wait: ${formatRange(range)}`),
    partiesAhead: (n: number) =>
      n === 0 ? "No one is ahead of you." : `${n} ${n === 1 ? "party" : "parties"} ahead of you.`,
    tooBig: (seats: number) => `Our biggest table seats ${seats}. Join and the host will help you.`,
    checkingWait: "Checking the current wait…",
    joining: "Joining…",
    alreadyInLine: "You're already in line",
    viewSpot: "View your spot",
    joinAsOther: "Join as a different party",
  },

  status: {
    finding: "Finding your spot in line…",
    notFoundTitle: "We couldn't find your spot",
    notFoundMessage: "This link may be old, or the host removed this party from the line.",
    offlineTitle: "Can't connect right now",
    offlineMessage: "Check your connection. This page will keep trying automatically.",
    reconnecting: "Reconnecting…",
    // Read together around the big number: "You're / #3 / in line".
    beforePosition: "You're",
    afterPosition: "in line",
    progressLabel: "Progress toward the front of the line",
    joinedAt: (position: number) => `Joined at #${position}`,
    next: "You're next!",
    frontOfLine: "Front of the line",
    // Bigger than the biggest table: no time, a person has to work it out.
    tooBig: (seats: number) => `Our biggest table seats ${seats}. The host will help you.`,
    keepOpen: "Keep this page open. It updates automatically.",
    sampleTitle: "Now you be the host",
    sampleBody: "Nobody works here, so call yourself. It skips you past the line.",
    sampleCall: "Call me to a table",
    sampleCalling: "Finding a table…",
    sampleLink: "Or do it from the host stand",
    demoTitle: "Nobody works at this one",
    demoBody: "White Crab is made up. Open the host stand in a new tab and call yourself.",
    demoLink: "Open the host stand",
  },

  // They have waited past the top of the range they were told.
  late: {
    title: "Longer than we said",
    said: (range: Range) => (range.tableFree ? "We said a table was free." : `We said ${minutes(range)}.`),
    cantTell: "We can't tell how much longer it will be.",
    place: "You still have your place in line.",
  },

  alert: {
    title: "Get an alert when it's your turn",
    body: "It can reach you with this page closed.",
    button: "Alert me when my table is ready",
    turningOn: "Turning on…",
    onTitle: "Alert is on",
    onBody: "We'll send one when your table is ready, even with this page closed. Alerts aren't tested on real phones yet, so look back here now and then.",
    iphoneIntro: "On iPhone and iPad this only works from the Home Screen, so add this page there first:",
    iphoneSteps: [
      "In Safari, tap Share. It may be under the ••• button.",
      "Tap “Add to Home Screen”, then “Add”.",
      "Open the new icon and tap “Alert me when my table is ready” there.",
    ],
    iphoneElse: "Rather not? Keep this page open with your sound on, and it will chime.",
    denied: "Alerts are blocked for this site. Keep this page open with your sound on, and it will chime.",
    unsupported: "This browser can't send alerts. Keep this page open with your sound on, and it will chime.",
    failed: "We couldn't turn on the alert. Try again, or keep this page open and it will chime.",
    // The alert itself.
    push: (restaurant: string, table: number | null) =>
      `${restaurant}${table === null ? "" : ` · Table ${table}`}. Please head to the host stand.`,
  },

  leave: {
    button: "I can't wait anymore",
    title: "Leave the line?",
    message: "You'll lose your spot and the restaurant will free it up for the next party.",
    confirm: "Yes, leave",
    cancel: "Stay in line",
    working: "Working…",
    doneTitle: "You've left the line",
    doneMessage: "Changed your mind? You can join again any time.",
    joinAgain: "Join again",
  },

  ready: {
    title: "Your table is ready!",
    table: (n: number) => `Table ${n}`,
    goToHost: "Please head to the host stand",
    notified: (sinceIso: string | null, now: number) =>
      `Notified ${sinceIso && now ? formatAgo(sinceIso, now) : "just now"}`,
    orderInKitchen: "Your pre-order is being prepared",
    // Sample line only: where to look next.
    sampleHost: "See your table on the host stand",
    sampleChanges: "See what changed since November",
  },

  seated: {
    title: "Enjoy your meal!",
    thanks: (name: string) => `Thanks for waiting, ${name}.`,
    yourOrder: "Your pre-order",
  },

  food: {
    ready: "Food is ready",
    // null = not worked out yet.
    readyIn: (minutes: number | null) => `Your food: ready in about ${minutes ?? "…"} min`,
  },

  order: {
    title: "Order while you wait",
    subtitle: "Drinks & starters, cooked as soon as your table is ready",
    groups: { Drinks: "Drinks", Starters: "Starters" } as Record<MenuGroup, string>,
    total: "Total",
    addOne: (item: string) => `Add one ${item}`,
    removeOne: (item: string) => `Remove one ${item}`,
    quantity: (n: number, item: string) => `${n} ${item}`,
    send: "Send to kitchen",
    sending: "Sending…",
    removeOrder: "Remove my order",
    keepCurrent: "Keep my current order",
    savedTitle: "Your order starts cooking when your table is ready",
    cookTime: (minutes: number) => `It takes about ${minutes} min once the kitchen starts.`,
    canChange: "You can change it until then.",
    edit: "Edit order",
    cancel: "Cancel order",
    cancelTitle: "Cancel your order?",
    cancelMessage: "The kitchen won't make it. You can still order again while you wait.",
    cancelConfirm: "Yes, cancel order",
    cancelling: "Cancelling…",
    keep: "Keep my order",
  },

  // What the server (or the connection) can answer a guest. The English text here must match the
  // server's word for word: that's how guestError() finds the Spanish. Tested on the real routes.
  errors: {
    offline: "Couldn't reach the restaurant. Check your connection and try again.",
    unknown: "Something went wrong. Please try again.",
    server: "Something went wrong on our end. Please try again in a moment.",
    restaurantNotFound: "We couldn't find that restaurant. Check the link and try again.",
    partyNotFound: "We couldn't find that party. It may have been removed from the line.",
    nameMissing: "Please enter a name for your party.",
    nameTooLong: `Please keep the name to ${NAME_MAX_LENGTH} characters or fewer.`,
    badSize: `Party size must be between ${MIN_PARTY_SIZE} and ${MAX_PARTY_SIZE}.`,
    badJoin: "Please enter your name and party size.",
    tooManyJoins: "A lot of parties just joined from this Wi-Fi. Please ask the host to add you.",
    lineBusy: "A lot of parties are joining at once. Please try again in a few minutes, or ask the host to add you.",
    tooFast: "Too many requests at once. Please wait a minute and try again.",
    notInLine: "This party is no longer in line.",
    busy: "This party was just updated by someone else. Please try again.",
    orderLocked: "Your table is ready, so the order can't be changed now.",
    orderNotList: "Please send your order as a list of items.",
    orderTooLong: `An order can have at most ${MAX_LINE_ITEMS} different items.`,
    orderUnknownItem: "Sorry, one of those items isn't on the menu.",
    orderBadQty: `Each item's quantity must be between 1 and ${MAX_ITEM_QTY}.`,
    orderRepeated: "Each menu item can only be listed once.",
    sampleVisitorsOnly: "Only the host can call this party.",
    noSampleTable: "Every table is taken right now. Please try again in a minute.",
  },
};

export type GuestText = typeof en;

const people = (n: number) => (n === 1 ? "1 persona" : `${n} personas`);

// "de 5 a 6 min aprox.", or "1 min aprox." when both ends match.
const TABLE_FREE_ES = "Hay una mesa libre ahora";
const waitRangeEs = ({ low, high, tableFree }: Range) =>
  tableFree ? TABLE_FREE_ES : low === high ? `${low} min aprox.` : `de ${low} a ${high} min aprox.`;

// "hace un momento", "hace 3 min", "hace 1 h 5 min"
function agoEs(sinceIso: string, now: number): string {
  const minutes = Math.floor((now - new Date(sinceIso).getTime()) / 60_000);
  if (minutes < 1) return "hace un momento";
  if (minutes < 60) return `hace ${minutes} min`;
  const rest = minutes % 60;
  return `hace ${Math.floor(minutes / 60)} h${rest === 0 ? "" : ` ${rest} min`}`;
}

// Machine-translated (see docs/PATCH-NOTES.md). Speaks to the guest as "tú".
const es: GuestText = {
  pageTitle: { join: "Únete a la fila", status: "Tu lugar en la fila", privacy: "Privacidad" },
  joinLine: "Unirme a la fila",
  tryAgain: "Intentar de nuevo",
  sampleNote: "Fila de muestra en un restaurante inventado.",
  partyOf: people,
  partyOfInline: people,
  waitRange: waitRangeEs,

  notFound: {
    title: "No encontramos el restaurante",
    message: "No hay ninguna lista de espera en este enlace. Revisa el código QR o pregunta en la recepción.",
  },

  join: {
    intro: "Esta página te avisará cuando tu mesa esté lista.",
    nameLabel: "Tu nombre",
    namePlaceholder: "p. ej., Alex",
    sizeLabel: "¿Cuántas personas son?",
    joiningAs: "Tu grupo:",
    currentWait: (range) => (range.tableFree ? TABLE_FREE_ES : `Espera: ${waitRangeEs(range)}`),
    partiesAhead: (n) =>
      n === 0 ? "No hay nadie antes que tú." : `Hay ${n} ${n === 1 ? "grupo" : "grupos"} antes que tú.`,
    tooBig: (seats) => `Nuestra mesa más grande es para ${seats}. Únete y en la recepción te ayudan.`,
    checkingWait: "Consultando la espera actual…",
    joining: "Uniéndote…",
    alreadyInLine: "Ya estás en la fila",
    viewSpot: "Ver mi lugar",
    joinAsOther: "Anotar a otro grupo",
  },

  status: {
    finding: "Buscando tu lugar en la fila…",
    notFoundTitle: "No encontramos tu lugar",
    notFoundMessage: "Puede que el enlace sea viejo o que el restaurante haya quitado a tu grupo de la fila.",
    offlineTitle: "No hay conexión en este momento",
    offlineMessage: "Revisa tu conexión. Esta página seguirá intentándolo sola.",
    reconnecting: "Reconectando…",
    beforePosition: "Tu lugar",
    afterPosition: "en la fila",
    progressLabel: "Avance hacia el frente de la fila",
    joinedAt: (position) => `Empezaste en el #${position}`,
    next: "¡Sigues tú!",
    frontOfLine: "Frente de la fila",
    tooBig: (seats) => `Nuestra mesa más grande es para ${seats}. En la recepción te ayudan.`,
    keepOpen: "Deja esta página abierta. Se actualiza sola.",
    sampleTitle: "Ahora tú eres el anfitrión",
    sampleBody: "Aquí no trabaja nadie, así que llámate tú. Te adelanta en la fila.",
    sampleCall: "Llámame a una mesa",
    sampleCalling: "Buscando una mesa…",
    sampleLink: "O hazlo desde la recepción (en inglés)",
    demoTitle: "Aquí no trabaja nadie",
    demoBody: "White Crab es inventado. Abre la recepción en otra pestaña y llámate tú.",
    demoLink: "Abrir la recepción (en inglés)",
  },

  late: {
    title: "Más de lo que dijimos",
    said: (range) => (range.tableFree ? "Dijimos que había una mesa libre." : `Dijimos ${range.low === range.high ? "" : `de ${range.low} a `}${range.high} min.`),
    cantTell: "No sabemos cuánto falta.",
    place: "Sigues teniendo tu lugar en la fila.",
  },

  alert: {
    title: "Recibe un aviso cuando sea tu turno",
    body: "Puede llegarte con esta página cerrada.",
    button: "Avísame cuando mi mesa esté lista",
    turningOn: "Activando…",
    onTitle: "Aviso activado",
    onBody: "Te avisaremos cuando tu mesa esté lista, aunque cierres esta página. Los avisos aún no se han probado en teléfonos reales, así que vuelve a mirar aquí de vez en cuando.",
    iphoneIntro: "En iPhone y iPad solo funciona desde la pantalla de inicio, así que primero agrega esta página ahí:",
    iphoneSteps: [
      "En Safari, toca Compartir. Puede estar en el botón •••.",
      "Toca “Agregar a Inicio” y luego “Agregar”.",
      "Abre el nuevo ícono y toca ahí “Avísame cuando mi mesa esté lista”.",
    ],
    iphoneElse: "¿Prefieres no hacerlo? Deja esta página abierta con el sonido activado y sonará.",
    denied: "Los avisos están bloqueados para este sitio. Deja esta página abierta con el sonido activado y sonará.",
    unsupported: "Este navegador no puede enviar avisos. Deja esta página abierta con el sonido activado y sonará.",
    failed: "No pudimos activar el aviso. Inténtalo de nuevo o deja esta página abierta y sonará.",
    push: (restaurant, table) =>
      `${restaurant}${table === null ? "" : ` · Mesa ${table}`}. Acércate a la recepción, por favor.`,
  },

  leave: {
    button: "Ya no puedo esperar",
    title: "¿Salir de la fila?",
    message: "Perderás tu lugar y el restaurante se lo dará al siguiente grupo.",
    confirm: "Sí, salir",
    cancel: "Seguir en la fila",
    working: "Un momento…",
    doneTitle: "Saliste de la fila",
    doneMessage: "¿Cambiaste de opinión? Puedes volver a unirte cuando quieras.",
    joinAgain: "Volver a la fila",
  },

  ready: {
    title: "¡Tu mesa está lista!",
    table: (n) => `Mesa ${n}`,
    goToHost: "Acércate a la recepción, por favor",
    notified: (sinceIso, now) => `Te avisamos ${sinceIso && now ? agoEs(sinceIso, now) : "hace un momento"}`,
    orderInKitchen: "Estamos preparando tu pedido",
    sampleHost: "Ver tu mesa en la recepción (en inglés)",
    sampleChanges: "Ver qué cambió desde noviembre (en inglés)",
  },

  seated: {
    title: "¡Buen provecho!",
    thanks: (name) => `Gracias por esperar, ${name}.`,
    yourOrder: "Tu pedido",
  },

  food: {
    ready: "Tu comida está lista",
    readyIn: (minutes) => `Tu comida: lista en ${minutes ?? "…"} min aprox.`,
  },

  order: {
    title: "Pide mientras esperas",
    subtitle: "Bebidas y entradas; las preparamos en cuanto tu mesa esté lista",
    groups: { Drinks: "Bebidas", Starters: "Entradas" },
    total: "Total",
    addOne: (item) => `Agregar uno: ${item}`,
    removeOne: (item) => `Quitar uno: ${item}`,
    quantity: (n, item) => `${n} ${item}`,
    send: "Enviar a la cocina",
    sending: "Enviando…",
    removeOrder: "Quitar mi pedido",
    keepCurrent: "Dejar mi pedido como está",
    savedTitle: "Empezaremos a preparar tu pedido cuando tu mesa esté lista",
    cookTime: (minutes) => `Tarda ${minutes} min aprox. desde que la cocina empieza.`,
    canChange: "Puedes cambiarlo hasta entonces.",
    edit: "Cambiar pedido",
    cancel: "Cancelar pedido",
    cancelTitle: "¿Cancelar tu pedido?",
    cancelMessage: "La cocina no lo preparará. Puedes volver a pedir mientras esperas.",
    cancelConfirm: "Sí, cancelar pedido",
    cancelling: "Cancelando…",
    keep: "Conservar mi pedido",
  },

  errors: {
    offline: "No pudimos comunicarnos con el restaurante. Revisa tu conexión e inténtalo de nuevo.",
    unknown: "Algo salió mal. Inténtalo de nuevo.",
    server: "Tuvimos un problema. Inténtalo de nuevo en un momento.",
    restaurantNotFound: "No encontramos ese restaurante. Revisa el enlace e inténtalo de nuevo.",
    partyNotFound: "No encontramos tu grupo. Puede que lo hayan quitado de la fila.",
    nameMissing: "Escribe un nombre para tu grupo.",
    nameTooLong: `El nombre puede tener ${NAME_MAX_LENGTH} caracteres como máximo.`,
    badSize: `El grupo debe ser de ${MIN_PARTY_SIZE} a ${MAX_PARTY_SIZE} personas.`,
    badJoin: "Escribe tu nombre y cuántas personas son.",
    tooManyJoins: "Muchos grupos se acaban de unir desde este wifi. Pídele al anfitrión que te agregue.",
    lineBusy: "Muchos grupos se están uniendo a la vez. Inténtalo de nuevo en unos minutos o pide en la recepción que te anoten.",
    tooFast: "Demasiadas solicitudes a la vez. Espera un minuto e inténtalo de nuevo.",
    notInLine: "Tu grupo ya no está en la fila.",
    busy: "Alguien acaba de actualizar tu grupo. Inténtalo de nuevo.",
    orderLocked: "Tu mesa ya está lista, así que el pedido ya no se puede cambiar.",
    orderNotList: "No pudimos leer tu pedido. Inténtalo de nuevo.",
    orderTooLong: `Un pedido puede tener ${MAX_LINE_ITEMS} productos distintos como máximo.`,
    orderUnknownItem: "Lo sentimos, uno de esos productos no está en el menú.",
    orderBadQty: `La cantidad de cada producto debe ser de 1 a ${MAX_ITEM_QTY}.`,
    orderRepeated: "Cada producto del menú solo puede aparecer una vez.",
    sampleVisitorsOnly: "Solo el anfitrión puede llamar a este grupo.",
    noSampleTable: "Todas las mesas están ocupadas. Inténtalo de nuevo en un minuto.",
  },
};

export const GUEST_TEXT: Record<Language, GuestText> = { en, es };

// A server or connection message in the guest's language. English shows it as sent. In Spanish an
// unlisted message becomes the general one, so English never leaks onto a Spanish page.
export function guestError(message: string, language: Language): string {
  if (language === "en") return message;
  const keys = Object.keys(en.errors) as (keyof GuestText["errors"])[];
  const key = keys.find((k) => en.errors[k] === message) ?? "unknown";
  return GUEST_TEXT[language].errors[key];
}
