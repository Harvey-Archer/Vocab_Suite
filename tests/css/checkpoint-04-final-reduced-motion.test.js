import { test, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import postcss from 'postcss';

test('Final Static Reduced-Motion Contract', () => {
  const teamsPath = path.resolve(__dirname, '../../src/styles/teams.css');
  const sharedPath = path.resolve(__dirname, '../../src/styles/shared-ui.css');

  const teamsCss = fs.readFileSync(teamsPath, 'utf8');
  const sharedCss = fs.readFileSync(sharedPath, 'utf8');

  const teamsRoot = postcss.parse(teamsCss);
  const sharedRoot = postcss.parse(sharedCss);

  let teamsReducedMotionRules = 0;
  let keyframeContainers = 0;
  let keyframeSteps = 0;

  teamsRoot.walkAtRules((atRule) => {
    if (atRule.name === 'media' && atRule.params.includes('prefers-reduced-motion')) {
      teamsReducedMotionRules++;
    }
    if (atRule.name === 'keyframes') {
      keyframeContainers++;
      atRule.walkRules(() => {
        keyframeSteps++;
      });
    }
  });

  let sharedReducedMotionRules = 0;
  sharedRoot.walkAtRules((atRule) => {
    if (atRule.name === 'media' && atRule.params.includes('prefers-reduced-motion')) {
      sharedReducedMotionRules++;
    }
  });

  // 1. Retained keyframe containers in teams.css: 6
  expect(keyframeContainers).toBe(6);
  // 2. Retained keyframe-step rules in teams.css: 15
  expect(keyframeSteps).toBe(15);
  // 3. Relevant prefers-reduced-motion containers in teams.css
  expect(teamsReducedMotionRules).toBeGreaterThan(0);
  // 4. Relevant prefers-reduced-motion containers in shared-ui.css
  expect(sharedReducedMotionRules).toBeGreaterThan(0);
});
