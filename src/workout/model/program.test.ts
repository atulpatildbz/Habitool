import { describe, expect, test } from 'vitest';
import { getCurrentWorkoutProgram, parseWorkoutProgram } from './program';

describe('workout program', () => {
  test('loads the complete seven-day, three-path program', () => {
    const program = getCurrentWorkoutProgram();

    expect(program.schemaVersion).toBe(1);
    expect(program.days).toHaveLength(7);
    expect(program.days.map((day) => day.originalWeekday)).toEqual([
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
      'Sunday',
    ]);

    for (const day of program.days) {
      expect(Object.keys(day.paths).sort()).toEqual(['full', 'short', 'snacks']);
      expect(day.items.length).toBeGreaterThan(0);
    }

    expect(program.exercises.dbBenchPress.name).toBe('DB bench press');
    expect(program.days[0].guidance).toContain('Do not repeat chest/back work');
    expect(program.globalRules).toContain(
      '20 min day: the listed snacks are part of that day. They replace volume you could not fit into the main session.',
    );
  });

  test('rejects a program with an unresolved exercise reference', () => {
    const program = getCurrentWorkoutProgram();
    const invalid = structuredClone(program);
    invalid.days[0].items[0].exerciseId = 'missingExercise';

    expect(() => parseWorkoutProgram(invalid)).toThrow(/unknown exercise/i);
  });
});
