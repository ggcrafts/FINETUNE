// FineTune V5 lab — the projects in few words: what the rooms show under the picture. Only facts, so the words
// don't compete with the images; the long texts stay in Portfolio Update (content.json), which also gives the
// year, the link and the software of each project. Anything set here wins over what is there. { en, pt }: the two languages (lang.js).
//   line: one plain sentence. role: for the list. facts: { label, value (big), note (small) }, in order.
//   head: the title of its text page (scripts/seo-build.mjs; the home does not show it).
//   tools: the software, when content.json does not say. films: their names. most: how many pictures (7, if not said).
const ROLE = { en: "Role", pt: "Função" }, DELIVERY = { en: "Delivery", pt: "Entrega" }, FORMAT = { en: "Format", pt: "Formato" }, ART = { en: "Art direction", pt: "Direção de arte" };
/** the last screen of the selected work: there is more to come */
export const SOON = { title: { en: "Under construction", pt: "Em construção" }, line: { en: "New work coming soon.", pt: "Novos trabalhos em breve." } };
export const CASE_COPY = {
  "hbo-bff": {
    title: "HBO Max",
    head: { en: "HBO Max: VFX and opening titles", pt: "HBO Max: VFX e aberturas" },
    line: { en: "VFX and opening titles for three productions.", pt: "VFX e aberturas para três produções." },
    role: "VFX, 3D, motion design",
    facts: [
      { label: DELIVERY, value: { en: "2 openings", pt: "2 aberturas" }, note: { en: "1 VFX campaign", pt: "1 campanha com VFX" } },
      { label: { en: "Productions", pt: "Produções" }, note: "BFF Nossa Voz\nUse Sua Voz\nO Melhor Verão das Nossas Vidas" },
      { label: ROLE, value: { en: "VFX and 3D", pt: "VFX e 3D" }, note: { en: "Compositing, motion design", pt: "Composição, motion design" } },
    ],
    // the films in media/films/hbo-bff, then the finished pieces that only Behance has
    films: [
      { en: "BFF Nossa Voz, neon logo", pt: "BFF Nossa Voz, logo neon" }, { en: "BFF Nossa Voz, transition", pt: "BFF Nossa Voz, transição" },
      { en: "BFF Nossa Voz, name titles", pt: "BFF Nossa Voz, letreiros de nome" }, { en: "BFF Nossa Voz, on stage", pt: "BFF Nossa Voz, no palco" },
      { en: "Use Sua Voz, opening", pt: "Use Sua Voz, abertura" }, { en: "O Melhor Verão das Nossas Vidas, opening", pt: "O Melhor Verão das Nossas Vidas, abertura" },
    ],
    also: [
      { name: "bff-stage", url: "https://www-ccv.adobe.io/v1/player/ccv/PmMTBXBh9sh/embed" },
      { name: "use-sua-voz-opening", url: "https://www-ccv.adobe.io/v1/player/ccv/UIw99mCLrmj/embed" },
      { name: "melhor-verao-opening", url: "https://www-ccv.adobe.io/v1/player/ccv/WM7v-6YY6FQ/embed" },
    ],
  },
  bravecto: {
    head: { en: "Bravecto Experience: 360° VR film", pt: "Bravecto Experience: filme em VR 360°" },
    client: { en: "MSD Animal Health", pt: "MSD Saúde Animal" },
    line: { en: "A VR film that puts you in a ship the size of a flea.", pt: "Um filme em VR que coloca você em uma nave do tamanho de uma pulga." },
    most: 13,
    // (content.json: role "Project lead · Art Director · 3D scenes & lighting · Post & VFX"; execution: the team he led; facts: ~45,000 frames)
    role: { en: "Project lead, art direction, 3D, VFX", pt: "Liderança do projeto, direção de arte, 3D, VFX" },
    facts: [
      { label: FORMAT, value: { en: "360° VR", pt: "VR 360°" }, note: { en: "8K render, 60 fps, about 45,000 frames", pt: "Render em 8K, 60 fps, cerca de 45 mil frames" } },
      { label: DELIVERY, value: { en: "2 films", pt: "2 filmes" }, note: { en: "Up to 10 min each", pt: "Até 10 min cada" } },
      { label: { en: "Reach", pt: "Alcance" }, value: "50+ headsets", note: { en: "Clinics and vet congresses", pt: "Clínicas e congressos veterinários" } },
      { label: ROLE, value: { en: "Project lead", pt: "Liderança do projeto" },
        note: { en: "Art direction, 3D, VFX\nTeam: script, storyboard, modelling, animation", pt: "Direção de arte, 3D, VFX\nEquipe: roteiro, storyboard, modelagem, animação" } },
    ],
  },
  craneleap: {
    title: "Crane Craze",
    head: { en: "Crane Craze: Magic Leap game trailer", pt: "Crane Craze: trailer de game para Magic Leap" },
    client: "Magic Leap",
    line: { en: "Game trailer built from the game's own 3D assets.", pt: "Trailer de game feito com os assets 3D do próprio jogo." },
    role: { en: "Art direction, 3D, VFX", pt: "Direção de arte, 3D, VFX" },
    facts: [
      { label: FORMAT, value: "1080p", note: "1 min 34 s" },
      { label: { en: "Platform", pt: "Plataforma" }, value: "Magic Leap", note: { en: "AR headset", pt: "Headset de AR" } },
      { label: ROLE, value: ART, note: { en: "Script, 3D, VFX, post", pt: "Roteiro, 3D, VFX, pós" } },
    ],
  },
  yes: {
    title: "YES! Idiomas",
    head: { en: "YES! Idiomas: two campaign films", pt: "YES! Idiomas: dois filmes de campanha" },
    short: "YES!",
    client: "YES! Idiomas",
    year: "2018, 2022",
    line: { en: "Two campaign films for a language school: Skate and Open Doors.", pt: "Dois filmes de campanha para uma escola de idiomas: Skate e Open Doors." },
    role: "Motion design, VFX",
    facts: [
      { label: DELIVERY, value: { en: "2 films", pt: "2 filmes" }, note: { en: "Skate, Diga Sim ao Mundo\nOpen Doors, with Maisa", pt: "Skate, Diga Sim ao Mundo\nOpen Doors, com Maisa" } },
      { label: FORMAT, value: "Live action", note: { en: "Green screen, 3D, graffiti", pt: "Chroma key, 3D, grafite" } },
      { label: ROLE, value: "Motion design, VFX", note: { en: "Compositing, finishing", pt: "Composição, finalização" } },
    ],
    // the vignette (content.json), then the 2018 film and his After Effects breakdown, from Behance
    films: [{ en: "Skate, Diga Sim ao Mundo", pt: "Skate, Diga Sim ao Mundo" }, { en: "Open Doors, with Maisa", pt: "Open Doors, com Maisa" }, { en: "Breakdown in After Effects", pt: "Breakdown no After Effects" }],
    also: [
      { name: "open-doors", url: "https://www.youtube.com/embed/TSvg8VpOJ4E" },
      { name: "breakdown", url: "https://www-ccv.adobe.io/v1/player/ccv/7C-uGKjhCCe/embed" },
    ],
  },
  "ggcrafts-ecomerce": {
    title: "GGCRAFTS",
    client: { en: "Card game accessories", pt: "Acessórios para card games" },
    year: "2026",
    line: { en: "Launch films and the Black Friday campaign.", pt: "Filmes de lançamento e campanha de Black Friday." },
    role: { en: "Art direction, design, 3D", pt: "Direção de arte, design, 3D" },
    facts: [
      { label: DELIVERY, value: { en: "4 films", pt: "4 filmes" }, note: { en: "Launches, Black Friday, reel opening", pt: "Lançamentos, Black Friday, abertura do reel" } },
      { label: "Black Friday", value: { en: "Site and social", pt: "Site e redes" }, note: { en: "Hero, banner, carousel, stories", pt: "Hero, banner, carrossel, stories" } },
      { label: ROLE, value: ART, note: { en: "Design, 3D, animation", pt: "Design, 3D, animação" } },
    ],
    tools: ["blender", "after-effects", "photoshop"],
    films: ["Art Signature", "Black Friday", { en: "GGBOX launch", pt: "Lançamento GGBOX" }, "Mochila Viajante"], // (in the order of media/films/ggcrafts-ecomerce)
    most: 10,
  },

  // only in the index
  "cooldown-animation-test-non-official": { title: "CoolDown", client: { en: "Study", pt: "Estudo" }, line: { en: "Unofficial logo intro.", pt: "Intro de logo não oficial." } },
  "true-riches": { client: "Twe Way Service", line: { en: "Teaser for a service launch.", pt: "Teaser de lançamento de um serviço." } },
  conectivo: { client: "SAE Digital", line: { en: "Enrollment campaign.", pt: "Campanha de matrículas." } },
  cleopatra: { line: { en: "Parallax animation for a mobile game.", pt: "Animação em parallax para um jogo mobile." } },
  "finetune-making-of": { title: "FineTune Making Of", line: { en: "This portfolio, directed by a designer and built with AI.", pt: "Este portfólio, dirigido por um designer e feito com IA." } },
  fuga: {
    title: "FUGA Tropical Lager",
    short: "FUGA",
    client: "FUGA",
    year: "2026",
    role: { en: "Art direction, 3D, motion, edit", pt: "Direção de arte, 3D, motion, edição" },
    line: { en: "Launch Reels for a tropical lager in an aluminium bottle, made for game night. AI generation guided by phone footage, and 3D closeups in Blender.", pt: "Reels de lançamento de uma lager tropical em garrafa de alumínio, feita para a noite de jogo. Geração com IA guiada por vídeos de celular, e closeups em 3D no Blender." },
    facts: [
      { label: DELIVERY, value: { en: "2 films", pt: "2 filmes" }, note: { en: "Reels 15 s, Stories 10 s", pt: "Reels 15 s, Stories 10 s" } },
      { label: FORMAT, value: "9:16", note: { en: "1080×1920, 30 fps", pt: "1080×1920, 30 fps" } },
      { label: ROLE, value: ART, note: { en: "3D, motion, edit, finish", pt: "3D, motion, edição, finalização" } },
    ],
    tools: ["blender", "after-effects", "illustrator", "photoshop", "higgsfield", "magnific"],
    films: [{ en: "Reels, 15 s", pt: "Reels, 15 s" }, { en: "Stories, 10 s", pt: "Stories, 10 s" }, { en: "The bottle's turn", pt: "O giro da garrafa" }, { en: "Blender closeups", pt: "Closeups no Blender" }], // (in the order of media/films/fuga)
    most: 8,
  },
  "combalista-making-of": {
    title: "Combalista Making Of",
    line: { en: "A pipeline that makes Magic: The Gathering shorts, and the live rig of the mascot who presents them.", pt: "Uma pipeline que produz shorts de Magic: The Gathering, e o rig ao vivo da mascote que os apresenta." },
    facts: [
      { label: DELIVERY, value: { en: "2 films", pt: "2 filmes" }, note: { en: "Making of, parts 1 and 2", pt: "Making of, partes 1 e 2" } },
      { label: { en: "Live rig", pt: "Rig ao vivo" }, value: { en: "300+ parts", pt: "300+ partes" }, note: { en: "12 eyes, 25 mouths, hair physics", pt: "12 olhos, 25 bocas, física no cabelo" } },
      { label: ROLE, value: { en: "Direction", pt: "Direção" }, note: { en: "Design, 3D, motion, pipeline", pt: "Design, 3D, motion, pipeline" } },
    ],
    films: [{ en: "Making of, part 2", pt: "Making of, parte 2" }, { en: "Making of, part 1", pt: "Making of, parte 1" }, { en: "Live rig, expressions", pt: "Live rig, expressões" }, { en: "Live rig, turn", pt: "Live rig, giro" }, { en: "Live rig, talking", pt: "Live rig, fala" }, { en: "Holofoil", pt: "Holofoil" }], // (in the order of media/films/combalista-making-of)
    most: 12,
  },
  "implanta-it-solution-explainer-video": { title: "Implanta IT", client: "Implanta IT Solutions", line: { en: "Explainer video for an IT company.", pt: "Vídeo explicativo para uma empresa de TI." },
    films: [{ en: "Explainer video, 1 min 52 s", pt: "Vídeo explicativo, 1 min 52 s" }] },
  "do-re-mundo-animacao-infantil": { title: "Dó-Ré Mundo", line: { en: "Children's animation.", pt: "Animação infantil." } },
  "gloria-e-aleluia-christmas-lyric-video": { title: "Glória e Aleluia", line: { en: "Christmas lyric video.", pt: "Lyric video de Natal." } },
  "secreto-lugar-animation": { title: "Secreto Lugar", line: { en: "3D animation with a 2D character.", pt: "Animação 3D com personagem 2D." } },
  "a-bencao-gabriel-guedes-ilustracoes": { title: "A Benção", line: { en: "Children's music video: illustration and animation.", pt: "Videoclipe infantil: ilustração e animação." } },
  "voo-sem-retorno-animacao": { title: "Vôo sem Retorno", line: { en: "Animated music video.", pt: "Videoclipe animado." } },
  "milky-way-motion-graphics": { title: "Milky Way", line: { en: "Vignette with character animation.", pt: "Vinheta com animação de personagem." } },
};

// the skills: the eight of content.json in four. Each has the LED wall to itself for a while, in its own colour (posters.js),
// and the colours go from cold to hot: the brain that feeds the wall boils more and more (core.js).
//   title: on the wall, in two lines. short: on the dial. from: the ones of content.json it stands for (for the projects that
//   show it). led, liquid: its light on the wall and in the jar, in linear colour. Its film: media/skills/<id>.webm
export const SKILLS = [
  { id: "3d", title: [{ en: "3D Motion", pt: "Motion 3D" }, "& Lookdev"], short: "3D", line: { en: "Modeling, animation, light and render.", pt: "Modelagem, animação, luz e render." }, tools: ["blender", "cinema-4d", "octane", "after-effects"],
    from: ["3d-motion", "lookdev"], color: "#1671FF", dark: "#0A2FC4", led: [0.04, 0.36, 1.5], liquid: [0.05, 0.5, 1.6] },
  { id: "vfx", title: ["VFX &", { en: "Compositing", pt: "Composição" }], short: "VFX", line: { en: "CG in live action: tracking, passes, grading.", pt: "CG em live action: tracking, passes, cor." }, tools: ["after-effects", "nuke", "davinci-resolve", "blender"],
    from: ["vfx-comp"], color: "#7B2BFF", dark: "#4407B8", led: [0.4, 0.06, 1.7], liquid: [0.55, 0.12, 1.8] },
  { id: "design", title: [{ en: "Art Direction", pt: "Direção de Arte" }, "& 2D"], short: "Design", line: { en: "Key visuals, titles and characters.", pt: "Key visuals, títulos e personagens." }, tools: ["photoshop", "illustrator", "figma", "after-effects", "premiere"],
    from: ["art-direction", "titles", "2d-animation"], color: "#FF1C8A", dark: "#B4045E", led: [1.35, 0.04, 0.42], liquid: [1.4, 0.07, 0.6] },
  { id: "code", title: [{ en: "AI &", pt: "IA & Tecnologia" }, { en: "Creative Tech", pt: "Criativa" }], short: { en: "AI & Code", pt: "IA & Código" }, line: { en: "Generative tools, scripts and web 3D.", pt: "Ferramentas generativas, scripts e 3D na web." }, tools: ["comfyui", "magnific", "runway", "claude", "python", "threejs"],
    from: ["ai-production", "creative-tech"], color: "#FF4510", dark: "#B81500", led: [1.45, 0.17, 0.02], liquid: [1.6, 0.26, 0.04] },
];
