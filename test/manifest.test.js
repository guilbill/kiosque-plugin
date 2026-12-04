// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.json', root), 'utf8'));

describe('manifest', () => {
  it('targets only the kiosque account pages', () => {
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.content_scripts[0].matches).toEqual(['https://villerslesnancy.kiosquefamille.fr/kiosque/moncompte/*']);
  });

  it('loads scripts in dependency order and every file exists', () => {
    const { js, css } = manifest.content_scripts[0];
    expect(js).toEqual([
      'src/parse.js',
      'src/render.js',
      'src/fetch-views.js',
      'src/print-data.js',
      'src/print-render.js',
      'src/edit-parse.js',
      'src/edit-render.js',
      'src/entry-parse.js',
      'src/entry-render.js',
      'src/main.js',
    ]);
    for (const file of [...js, ...css]) expect(existsSync(new URL(file, root))).toBe(true);
  });

  it('can be signed by Firefox: fixed id, no data collection', () => {
    const { gecko } = manifest.browser_specific_settings;
    expect(gecko.id).toBe('kiosque-famille@guilbill');
    expect(gecko.data_collection_permissions).toEqual({ required: ['none'] });
    expect(Number.parseFloat(gecko.strict_min_version)).toBeGreaterThanOrEqual(140);
  });

  it('runs on Firefox for Android too', () => {
    const android = manifest.browser_specific_settings.gecko_android;
    expect(Number.parseFloat(android.strict_min_version)).toBeGreaterThanOrEqual(142);
  });

  it('ships every icon it declares', () => {
    expect(Object.keys(manifest.icons)).toEqual(['16', '32', '48', '96', '128']);
    for (const file of Object.values(manifest.icons)) expect(existsSync(new URL(file, root))).toBe(true);
  });
});
