import { matchScore, normalize } from '../text';

describe('comparar lo dicho con lo esperado', () => {
  it('ignora mayúsculas y puntuación', () => {
    expect(normalize("Hi! I'm Ana.")).toEqual(['hi', "i'm", 'ana']);
  });

  it('acepta contracciones dichas completas', () => {
    expect(matchScore("I'm in apartment 5.", 'I am in apartment 5').score).toBe(1);
  });

  it('dice qué palabras faltaron', () => {
    const r = matchScore('Nice to meet you, Helen.', 'nice meet you');
    expect(r.score).toBeCloseTo(3 / 5);
    expect(r.missing).toEqual(['to', 'helen']);
  });

  it('frase vacía vale cero', () => {
    expect(matchScore('', 'hello').score).toBe(0);
  });
});
