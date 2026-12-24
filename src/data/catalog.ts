import type { GenreCollection } from '../types';

export const HERO_BANNER_IMAGE = '/src/assets/images/hero_nyoni_studio_1798120464601.jpg';

export const GENRE_COLLECTIONS: GenreCollection[] = [
  {
    id: 'bongo-flava',
    title: 'Bongo Flava',
    subtitle: 'Vibe ya Pwani · Dar es Salaam',
    subtitleEn: 'Coastal Vibe · Dar es Salaam',
    image: '/src/assets/images/cover_bongo_flava_1798120463292.jpg',
    tracks: [
      { title: 'Yatapita', artist: 'Diamond Platnumz', query: 'Diamond Platnumz Yatapita' },
      { title: 'Single Again', artist: 'Harmonize', query: 'Harmonize Single Again' },
      { title: 'Kwikwi', artist: 'Zuchu', query: 'Zuchu Kwikwi' },
      { title: 'Mahaba', artist: 'Alikiba', query: 'Alikiba Mahaba' },
    ],
  },
  {
    id: 'afrobeats',
    title: 'Afrobeats',
    subtitle: 'Mdundo wa Afrika Magharibi',
    subtitleEn: 'West African Rhythms',
    image: '/src/assets/images/cover_afrobeats_1798120464259.jpg',
    tracks: [
      { title: 'Last Last', artist: 'Burna Boy', query: 'Burna Boy Last Last' },
      { title: 'Calm Down', artist: 'Rema', query: 'Rema Calm Down' },
      { title: 'Buga', artist: 'Kizz Daniel', query: 'Kizz Daniel Buga' },
      { title: 'Lonely At The Top', artist: 'Asake', query: 'Asake Lonely At The Top' },
    ],
  },
  {
    id: 'amapiano',
    title: 'Amapiano',
    subtitle: 'Log drum na sauti za kisasa',
    subtitleEn: 'Log drums & fresh grooves',
    image: '/src/assets/images/cover_amapiano_1798120466393.jpg',
    tracks: [
      { title: 'Water', artist: 'Tyla', query: 'Tyla Water' },
      { title: 'Tshwala Bam', artist: 'TitoM & Yuppe', query: 'TitoM Yuppe Tshwala Bam' },
      { title: 'Mnike', artist: 'Tyler ICU', query: 'Tyler ICU Mnike' },
      { title: 'Koo Koo Fun', artist: 'Major Lazer', query: 'Major Lazer Koo Koo Fun' },
    ],
  },
  {
    id: 'kimataifa',
    title: 'Kimataifa',
    subtitle: 'Nyimbo kali zinazovuma duniani',
    subtitleEn: 'Trending global hits',
    image: '/src/assets/images/cover_global_hits_1798120468478.jpg',
    tracks: [
      { title: 'Faded', artist: 'Alan Walker', query: 'Alan Walker Faded' },
      { title: 'Blinding Lights', artist: 'The Weeknd', query: 'The Weeknd Blinding Lights' },
      { title: 'Die With A Smile', artist: 'Lady Gaga & Bruno Mars', query: 'Lady Gaga Bruno Mars Die With A Smile' },
      { title: 'Shape of You', artist: 'Ed Sheeran', query: 'Ed Sheeran Shape of You' },
    ],
  },
];

export const QUICK_PICKS = [
  { title: 'Faded', artist: 'Alan Walker', query: 'Alan Walker Faded', genre: 'Kimataifa' },
  { title: 'Yatapita', artist: 'Diamond Platnumz', query: 'Diamond Platnumz Yatapita', genre: 'Bongo Flava' },
  { title: 'Water', artist: 'Tyla', query: 'Tyla Water', genre: 'Amapiano' },
  { title: 'Last Last', artist: 'Burna Boy', query: 'Burna Boy Last Last', genre: 'Afrobeats' },
  { title: 'Single Again', artist: 'Harmonize', query: 'Harmonize Single Again', genre: 'Bongo Flava' },
  { title: 'Calm Down', artist: 'Rema', query: 'Rema Calm Down', genre: 'Afrobeats' },
  { title: 'Tshwala Bam', artist: 'TitoM & Yuppe', query: 'TitoM Yuppe Tshwala Bam', genre: 'Amapiano' },
  { title: 'Kwikwi', artist: 'Zuchu', query: 'Zuchu Kwikwi', genre: 'Bongo Flava' },
];
