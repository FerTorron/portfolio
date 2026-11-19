/**
 * CV en Drive, uno por idioma. La versión lectura usa el de su idioma (Sobre mí y Contacto);
 * el juego, el de español (Obelisco y teléfono). Para servirlo desde el sitio, poner el PDF
 * en /public y usar su ruta (por ejemplo '/cv-fernando-torron.pdf').
 */
export const CV_URLS = {
  es: 'https://drive.google.com/file/d/1m8_sXq5JXBgo40uJlTfaOxbEQDZmcnFv/view?usp=sharing',
  en: 'https://drive.google.com/file/d/1ij6yUyKKG-SxWZGnj2nc9c82zmlwq1_5/view?usp=sharing',
} as const;

/** El del juego, que es solo en español. */
export const CV_URL: string | null = CV_URLS.es;

export const NOMBRE = 'Fernando Torrón';
export const EMAIL = 'fertorron21@gmail.com';
export const LINKEDIN_URL = 'https://www.linkedin.com/in/fertorron';
export const GITHUB_URL = 'https://github.com/FerTorron';
