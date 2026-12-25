// The words of /privacy, in English and Spanish. Written from what the code does: change the code, change
// this. The numbers are handed in by the page from the code's own limits, so they can't drift apart.

import type { Language } from "./language";

export type PrivacyNumbers = {
  partyDays: number;
  demoPartyDays: number;
  oldPartyGraceDays: number;
  alertHours: number;
  addressMinutes: number;
  addressHours: number;
  staffCookieDays: number;
};

export type PrivacyText = {
  intro: string;
  updated: string;
  sections: { title: string; points: string[] }[];
  howLong: { title: string; rows: [what: string, time: string][]; note: string };
  remove: { title: string; before: string; link: string; after: string };
  last: { title: string; points: string[] }[];
};

const days = (n: number) => (n === 1 ? "1 day" : `${n} days`);
const dias = (n: number) => (n === 1 ? "1 día" : `${n} días`);

export const PRIVACY_TEXT: Record<Language, (n: PrivacyNumbers) => PrivacyText> = {
  en: (n) => ({
    intro:
      "I built LineLess and I run it on my own. It has no guest accounts, no ads and no visitor statistics. It does keep what a restaurant needs to run its line. Here is what that is, where it goes and when it goes away.",
    updated: "Last updated December 24, 2026",
    sections: [
      {
        title: "If you join a line",
        points: [
          "LineLess keeps the name you type, your party size, any food you pick, when you joined, the wait you were told, your table, and how it ended: seated, left or removed. A first name or a nickname is enough.",
          "The restaurant's staff, host and owner use it to run the line and to see how long people waited.",
          "Your own page has a long, random link. Anyone you give that link to can see your page, change your food order and take you out of the line.",
          "If you turn on the table alert, your browser gives LineLess an address for sending it. The alert says which restaurant and which table. It travels through your browser maker's own service, from Google, Apple, Mozilla or Microsoft, and is scrambled on the way so they can't read it.",
        ],
      },
      {
        title: "If you try the demo",
        points: [
          "White Crab is made up and its PINs are public, so anyone can open its host stand and read the names in its line. Use a made-up name there.",
        ],
      },
      {
        title: "If you run a restaurant",
        points: [
          "LineLess keeps your restaurant's name, tables, room map, menu, average spend, time zone, and your three PINs, scrambled, never as you typed or saw them.",
          "Anyone with the link to your line can see the restaurant's name, its menu and the current wait.",
          "Names your host types in are kept the same way as names guests type themselves.",
        ],
      },
      {
        title: "Where it is kept",
        points: [
          "Vercel runs the site. Like any web host, it sees the internet (IP) address, the browser and the page of every visit.",
          "Upstash runs the database. The parties, restaurants, alert addresses and counters on this page are stored there.",
          "LineLess also counts tries per IP address, to stop made-up parties and people guessing PINs. The address is part of that counter. A second count, of how often an address asks for pages, stays in the server's own memory and starts over every few minutes.",
          "When something breaks, the error log says what went wrong, without names, orders or PINs.",
          "I don't sell any of it or give it to anyone else.",
        ],
      },
      {
        title: "On your own phone or tablet",
        points: [
          "One cookie remembers English or Spanish. It is only set if you tap the language button, and it goes when you close the browser.",
          `One cookie remembers a restaurant's tablet for ${days(n.staffCookieDays)} after a right PIN, so a stranger's wrong tries can't lock the host out. The demo doesn't use it.`,
          "The browser also stores which party is yours, your last try at joining, and whether your alert is on. That stays until you clear the site's data. On staff screens it stores the PIN until the tab is closed.",
          "If you turn on the alert, a small helper stays in the browser to show it.",
        ],
      },
    ],
    howLong: {
      title: "How long it is kept",
      rows: [
        ["A guest's party", `${days(n.partyDays)} after joining, then it deletes itself`],
        ["A party in the demo", `${days(n.demoPartyDays)} after joining`],
        ["The address for your alert", `Until the alert is sent or you leave the line, ${n.alertHours} hours at most`],
        ["Counters with an IP address", `${n.addressMinutes} minutes for most of them, ${n.addressHours} hours at most`],
        ["A restaurant's setup", "Until the restaurant asks me to delete it"],
      ],
      note: `These times started in December 2026. A party from before that may stay up to ${days(n.oldPartyGraceDays)} after the change, even if it is older than ${days(n.partyDays)}. Vercel and Upstash may keep their own logs and backups for longer.`,
    },
    remove: {
      title: "Want something deleted sooner?",
      before: "Write to me on ",
      link: "the project's GitHub page",
      after:
        ". Everyone can read what is written there, so give only the restaurant's name and about when you joined, not your own name. For a whole restaurant, I'll ask you to show that it's yours.",
    },
    last: [
      { title: "Children", points: ["LineLess isn't made for children to use alone. If you're under 13, ask a grown-up to join the line."] },
      { title: "If this page changes", points: ["The date at the top changes with it."] },
    ],
  }),
  es: (n) => ({
    intro:
      "Hice LineLess y lo manejo por mi cuenta. No tiene cuentas de clientes, ni anuncios, ni estadísticas de visitas. Sí guarda lo que un restaurante necesita para llevar su fila. Aquí digo qué es, adónde va y cuándo se borra.",
    updated: "Actualizado el 24 de diciembre de 2026",
    sections: [
      {
        title: "Si te unes a una fila",
        points: [
          "LineLess guarda el nombre que escribes, cuántos son, la comida que eliges, a qué hora te uniste, la espera que te dijimos, tu mesa y cómo terminó: en la mesa, te fuiste o te quitaron de la fila. Basta con un nombre de pila o un apodo.",
          "El personal, el anfitrión y el dueño del restaurante lo usan para llevar la fila y para ver cuánto esperó la gente.",
          "Tu página tiene un enlace largo y al azar. Quien reciba ese enlace de ti puede ver tu página, cambiar tu pedido y sacarte de la fila.",
          "Si activas el aviso de mesa, tu navegador le da a LineLess una dirección para enviarlo. El aviso dice qué restaurante y qué mesa. Pasa por el servicio del fabricante de tu navegador (Google, Apple, Mozilla o Microsoft) y va cifrado, así que no pueden leerlo.",
        ],
      },
      {
        title: "Si pruebas la demo",
        points: [
          "White Crab es inventado y sus PIN son públicos: cualquiera puede abrir su recepción y leer los nombres de su fila. Usa ahí un nombre inventado.",
        ],
      },
      {
        title: "Si tienes un restaurante",
        points: [
          "LineLess guarda el nombre del restaurante, las mesas, el plano, el menú, el gasto promedio, la zona horaria y tus tres PIN, codificados, nunca tal como los ves.",
          "Cualquiera con el enlace de tu fila puede ver el nombre del restaurante, el menú y la espera actual.",
          "Los nombres que escribe tu anfitrión se guardan igual que los que escriben los clientes.",
        ],
      },
      {
        title: "Dónde se guarda",
        points: [
          "Vercel aloja el sitio. Como cualquier servicio de alojamiento, ve la dirección de internet (IP), el navegador y la página de cada visita.",
          "Upstash lleva la base de datos. Ahí se guardan los grupos, los restaurantes, las direcciones de los avisos y los contadores de esta página.",
          "LineLess también cuenta los intentos por dirección IP, para frenar los grupos inventados y a quien intenta adivinar un PIN. La dirección forma parte de ese contador. Otra cuenta, de cuántas veces pide páginas una dirección, se queda en la memoria del servidor y vuelve a empezar cada pocos minutos.",
          "Cuando algo falla, el registro de errores dice qué pasó, sin nombres, pedidos ni PIN.",
          "No vendo nada de esto ni se lo doy a nadie más.",
        ],
      },
      {
        title: "En tu teléfono o tableta",
        points: [
          "Una cookie recuerda si elegiste inglés o español. Solo se crea si tocas el botón de idioma y se borra al cerrar el navegador.",
          `Una cookie recuerda la tableta de un restaurante durante ${dias(n.staffCookieDays)} después de un PIN correcto, para que los intentos de un extraño no dejen fuera al anfitrión. La demo no la usa.`,
          "El navegador también guarda cuál es tu grupo, tu último intento de unirte y si tu aviso está activado. Eso se queda hasta que borres los datos del sitio. En las pantallas del personal guarda el PIN hasta que se cierra la pestaña.",
          "Si activas el aviso, un pequeño programa se queda en el navegador para mostrarlo.",
        ],
      },
    ],
    howLong: {
      title: "Cuánto tiempo se guarda",
      rows: [
        ["El grupo de un cliente", `${dias(n.partyDays)} desde que se une; luego se borra solo`],
        ["Un grupo en la demo", `${dias(n.demoPartyDays)} desde que se une`],
        ["La dirección para tu aviso", `Hasta que se envía el aviso o sales de la fila, ${n.alertHours} horas como máximo`],
        ["Contadores con una dirección IP", `${n.addressMinutes} minutos casi todos, ${n.addressHours} horas como máximo`],
        ["Los datos de un restaurante", "Hasta que el restaurante me pida borrarlos"],
      ],
      note: `Estos plazos empezaron en diciembre de 2026. Un grupo de antes puede quedarse hasta ${dias(n.oldPartyGraceDays)} después del cambio, aunque tenga más de ${dias(n.partyDays)}. Vercel y Upstash pueden guardar sus propios registros y copias por más tiempo.`,
    },
    remove: {
      title: "¿Quieres que borre algo antes?",
      before: "Escríbeme en ",
      link: "la página del proyecto en GitHub",
      after:
        ". Lo que se escribe ahí lo puede leer todo el mundo, así que pon solo el nombre del restaurante y más o menos cuándo te uniste, no tu nombre. Para borrar un restaurante entero, te pediré que muestres que es tuyo.",
    },
    last: [
      { title: "Niños", points: ["LineLess no está hecho para que lo usen niños solos. Si tienes menos de 13 años, pide a un adulto que se una a la fila."] },
      { title: "Si esta página cambia", points: ["La fecha de arriba cambia también."] },
    ],
  }),
};
