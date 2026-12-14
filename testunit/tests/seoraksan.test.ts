import { test, expect } from 'vitest'
import { IsSeoraksanEndpoint } from '@userscript/tunneled-schema.js'
import { type SeoraksanEndpoint, SeoraksanEndpointBlock } from '@userscript/resource.js'

// Every tunnelled chzzk API reply shares this envelope; only `content` differs.
const Reply = (Content: unknown, Code = 200) => JSON.stringify({ 'code': Code, 'message': null, 'content': Content })

const Flags = [false, true]

// Other replies that reach the same hook on a live page. Field types are as captured from the
// site; values are placeholders.
const OtherContents: Record<string, unknown> = {
  'live detail': {
    'liveId': 12345678,
    'liveTitle': 'title',
    'status': 'OPEN',
    'chatChannelId': 'N00000',
    'livePlaybackJson': null,
    'playbackLiveId': null,
    'adParameter': { 'tag': 'none' },
    'dab': false,
    'skipPreRollAd': false
  },
  'live playback json': {
    'playbackJson': '{"meta":{"liveId":"12345678"}}',
    'playbackLiveId': 12345678,
    'pq': [],
    'tmp': true
  },
  'meta-complete': null
}

test('IsSeoraksanEndpoint returns true for every combination of explicit flags', () => {
  for (const PreRoll of Flags) {
    for (const MidRoll of Flags) {
      const Content = {
        'playerAdDisplayResponse': { 'preRoll': PreRoll, 'midRoll': MidRoll, 'postRoll': true },
        'livePlaybackJson': null
      }

      expect(IsSeoraksanEndpoint(Reply(Content)), JSON.stringify(Content)).toBe(true)
    }
  }
})

test('IsSeoraksanEndpoint returns false unless code is 200 and postRoll is true', () => {
  const Content = {
    'playerAdDisplayResponse': { 'preRoll': true, 'midRoll': true, 'postRoll': true },
    'livePlaybackJson': null
  }
  const WithoutPostRoll = {
    'playerAdDisplayResponse': { 'preRoll': true, 'midRoll': true, 'postRoll': false },
    'livePlaybackJson': null
  }

  expect(IsSeoraksanEndpoint(Reply(Content, 500))).toBe(false)
  expect(IsSeoraksanEndpoint(Reply(WithoutPostRoll))).toBe(false)
})

test('IsSeoraksanEndpoint returns false for other replies on the same tunnel', () => {
  for (const [Name, Content] of Object.entries(OtherContents)) {
    expect(IsSeoraksanEndpoint(Reply(Content)), Name).toBe(false)
  }
})

test('SeoraksanEndpointBlock turns explicit preRoll and midRoll off and keeps the rest', () => {
  for (const PreRoll of Flags) {
    for (const MidRoll of Flags) {
      const Content = {
        'playerAdDisplayResponse': { 'preRoll': PreRoll, 'midRoll': MidRoll, 'postRoll': true },
        'livePlaybackJson': null
      }

      const Blocked = SeoraksanEndpointBlock(JSON.parse(Reply(Content)) as SeoraksanEndpoint)

      expect(Blocked).toEqual({
        'code': 200,
        'message': null,
        'content': {
          'playerAdDisplayResponse': { 'preRoll': false, 'midRoll': false, 'postRoll': true },
          'livePlaybackJson': null
        }
      })
    }
  }
})