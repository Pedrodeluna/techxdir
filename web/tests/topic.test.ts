import assert from 'node:assert/strict'
import { test } from 'node:test'
import { topicOf, topicPercent } from '../src/features/sources/topic.ts'

test('a doubtful suggestion never shows a percentage at the tech or not-tech limit', () => {
  assert.equal(topicOf(0.846, 0.85), 'unsure')
  assert.equal(topicPercent(0.846, 0.85), 84)
  assert.equal(topicOf(0.154, 0.85), 'unsure')
  assert.equal(topicPercent(0.154, 0.85), 16)
  assert.equal(topicPercent(0.5, 0.85), 50)
  assert.equal(topicPercent(0.8449, 0.85), 84)
})

test('tech and not-tech percentages are the rounded score', () => {
  assert.equal(topicPercent(0.85, 0.85), 85)
  assert.equal(topicPercent(0.996, 0.85), 100)
  assert.equal(topicPercent(0.15, 0.85), 15)
  assert.equal(topicOf(null, 0.85), 'none')
})

test('a threshold with decimals keeps the doubtful range open', () => {
  assert.equal(topicPercent(0.8549, 0.855), 85)
  assert.equal(topicPercent(0.1451, 0.855), 15)
  assert.equal(topicPercent(0.6, 0.7), 60)
  assert.equal(topicPercent(0.699, 0.7), 69)
})
