import '@testing-library/jest-dom/vitest';

import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// jsdom non implementa scrollTo, e il router lo chiama a ogni navigazione:
// senza questo stub ogni test stampa un "Not implemented" che non è un difetto.
vi.stubGlobal('scrollTo', vi.fn());

// Smonta l'albero React dopo ogni test: senza, un test vede i nodi lasciati
// dal precedente e passa (o fallisce) per il motivo sbagliato.
afterEach(() => {
  cleanup();
});
