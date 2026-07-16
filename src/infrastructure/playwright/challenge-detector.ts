import type { Page } from 'playwright';

const challengeSignals = [
  'antes de continuarmos',
  'pressione e segure',
  'desafio contra robôs',
];

export class ChallengeDetector {
  async isDetected(page: Page): Promise<boolean> {
    const frameTexts = await Promise.all(
      page.frames().map(async (frame) =>
        (await frame.locator('body').innerText().catch(() => '')).toLocaleLowerCase('pt-BR'),
      ),
    );

    return frameTexts.some((text) =>
      challengeSignals.some((signal) => text.includes(signal)),
    );
  }
}
