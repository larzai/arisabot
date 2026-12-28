// loadConverter.mjs
import pkg from '../lib/converter.js';
const { toAudio } = pkg;

export async function callToAudio(data, ext) {
    return await toAudio(data, ext);
}
