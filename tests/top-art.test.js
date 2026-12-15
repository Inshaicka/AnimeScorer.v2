import test from 'node:test'
import assert from 'node:assert/strict'
import { topArtKey } from '../src/domain/topArt.js'

test('арт следует за тайтлом по Shikimori ID и ссылке на постер', () => {
  assert.equal(topArtKey({ title: 'Любое название', seasons: [{ shikiId: '19' }] }), 'monster')
  assert.equal(topArtKey({ poster: 'https://shikimori.one/uploads/poster/animes/52991/main.jpg' }), 'frieren')
  assert.equal(topArtKey({ shikiId: 9253 }), 'steins')
})

test('старые записи без ID распознаются по точным названиям', () => {
  assert.equal(topArtKey({ title: 'Монстр' }), 'monster')
  assert.equal(topArtKey({ title: 'Фрирен' }), 'frieren')
  assert.equal(topArtKey({ title: 'Провожающая в последний путь Фрирен' }), 'frieren')
  assert.equal(topArtKey({ title: 'Steins;Gate' }), 'steins')
  assert.equal(topArtKey({ title: 'Steins;Gate 0' }), null)
  assert.equal(topArtKey({ title: 'Monster Musume' }), null)
  assert.equal(topArtKey({ title: 'Другое аниме' }), null)
})
