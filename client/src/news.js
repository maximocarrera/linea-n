// Noticias de la barra de arriba de la portada. La primera es la que se ve al entrar.
// Para agregar una: un id nuevo (si alguien cerró la barra, una noticia nueva la vuelve a mostrar),
// el texto y, si querés, links [{ text, href }] que se muestran después del texto.
export const NEWS = [
  {
    id: 'preguntas-2026-12',
    tag: 'Nuevas preguntas',
    text: 'Sumamos capitales, animales por letra, presidentes de EE.UU., villanos de Spider-Man y más.',
  },
  {
    id: 'streamers-2026-12',
    tag: 'Gracias',
    text: 'A los streamers que se subieron al vagón:',
    // El color al pasar el mouse sale del link: kick.com en verde, twitch.tv en violeta.
    links: [
      { text: 'Mernuel', href: 'https://kick.com/mernuel' },
      { text: 'Facubanzas', href: 'https://kick.com/facubanzas' },
      { text: 'Lokonazo', href: 'https://kick.com/lokonazo1' },
      { text: 'Margim', href: 'https://kick.com/margiim' },
      { text: 'Valenndisalvo', href: 'https://kick.com/valenndisalvo' },
      { text: 'Schapiramanuk', href: 'https://kick.com/schapiramanuk' },
      { text: 'Caccco', href: 'https://kick.com/caccco' },
      { text: 'Pipant', href: 'https://www.twitch.tv/pipant' },
    ],
  },
];
