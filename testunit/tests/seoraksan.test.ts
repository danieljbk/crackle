import { test, expect } from 'vitest'
import { IsSeoraksanEndpoint } from '@userscript/tunneled-schema.js'
import { type SeoraksanAliasedEndpoint, type SeoraksanEndpoint, SeoraksanEndpointBlock } from '@userscript/resource.js'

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

test('IsSeoraksanEndpoint returns true for the aliased reply captured on 2026-12-14', () => {
  const Captured = '{"code":200,"message":null,"content":{"livePlaybackJson":{"liveId":true,"chatChannelId":true}}}'

  expect(IsSeoraksanEndpoint(Captured)).toBe(true)
})

test('IsSeoraksanEndpoint returns true for every combination of aliased flags', () => {
  for (const LiveId of Flags) {
    for (const ChatChannelId of Flags) {
      const Content = { 'livePlaybackJson': { 'liveId': LiveId, 'chatChannelId': ChatChannelId } }

      expect(IsSeoraksanEndpoint(Reply(Content)), JSON.stringify(Content)).toBe(true)
    }
  }
})

test('IsSeoraksanEndpoint returns false for real playback identifiers under livePlaybackJson', () => {
  const Content = { 'livePlaybackJson': { 'liveId': 12345678, 'chatChannelId': 'N00000' } }

  expect(IsSeoraksanEndpoint(Reply(Content))).toBe(false)
})

type Json = Record<string, unknown>

// What the page does with the content of a Seoraksan reply, transcribed from the site bundle:
//
//   pre = 'playerAdDisplayResponse' in r ? r.playerAdDisplayResponse.preRoll : r.livePlaybackJson.liveId
//   mid = 'playerAdDisplayResponse' in r ? r.playerAdDisplayResponse.midRoll : r.livePlaybackJson.chatChannelId
//
// Returns [pre, mid]. Throws where the page would throw.
const PageReadsAdFlags = (Content: Json): unknown[] => {
  if ('playerAdDisplayResponse' in Content) {
    const Holder = Content['playerAdDisplayResponse'] as Json
    return [Holder['preRoll'], Holder['midRoll']]
  }
  const Holder = Content['livePlaybackJson'] as Json
  return [Holder['liveId'], Holder['chatChannelId']]
}

// The paths of the two flags the page reads from Content.
const PageFlagPaths = (Content: Json): string[] => 'playerAdDisplayResponse' in Content
  ? ['content.playerAdDisplayResponse.preRoll', 'content.playerAdDisplayResponse.midRoll']
  : ['content.livePlaybackJson.liveId', 'content.livePlaybackJson.chatChannelId']

// Returns the dotted paths at which Before and After differ.
const ChangedPaths = (Before: unknown, After: unknown, Path = ''): string[] => {
  const BothRecords = typeof Before === 'object' && Before !== null && typeof After === 'object' && After !== null
  if (!BothRecords) {
    return Object.is(Before, After) ? [] : [Path]
  }
  const Keys = new Set([...Object.keys(Before), ...Object.keys(After)])
  return [...Keys].flatMap(Key => ChangedPaths((Before as Json)[Key], (After as Json)[Key], Path === '' ? Key : `${Path}.${Key}`))
}

test('Seoraksan validation and blocking agree with what the page reads', () => {
  // Every pairing of a playerAdDisplayResponse value with a livePlaybackJson value, including
  // each key being absent, malformed, or holding flags the page would ignore.
  const Absent = Symbol('absent')
  const ExplicitChoices: unknown[] = [
    Absent,
    null,
    'string',
    ...Flags.flatMap(PreRoll => Flags.map(MidRoll => ({ 'preRoll': PreRoll, 'midRoll': MidRoll, 'postRoll': true }))),
    { 'preRoll': true, 'midRoll': true, 'postRoll': false },
    { 'preRoll': 1, 'midRoll': true, 'postRoll': true },
    { 'preRoll': true, 'midRoll': 0, 'postRoll': true },
    { 'preRoll': true }
  ]
  const AliasedChoices: unknown[] = [
    Absent,
    null,
    'string',
    ...Flags.flatMap(LiveId => Flags.map(ChatChannelId => ({ 'liveId': LiveId, 'chatChannelId': ChatChannelId }))),
    { 'liveId': 12345678, 'chatChannelId': 'N00000' },
    { 'liveId': 12345678, 'chatChannelId': true },
    { 'liveId': true, 'chatChannelId': 'N00000' },
    { 'liveId': true }
  ]

  let Accepted = 0
  for (const Explicit of ExplicitChoices) {
    for (const Aliased of AliasedChoices) {
      const Content: Json = {}
      if (Explicit !== Absent) Content['playerAdDisplayResponse'] = Explicit
      if (Aliased !== Absent) Content['livePlaybackJson'] = Aliased
      const Text = Reply(Content)

      // A reply is a Seoraksan reply iff the page would read two booleans from it. The explicit
      // shape must also say postRoll: true, as it always has.
      let PageReadsTwoBooleans: boolean
      try {
        PageReadsTwoBooleans = PageReadsAdFlags(Content).every(Flag => typeof Flag === 'boolean')
      } catch {
        PageReadsTwoBooleans = false
      }
      const Expected = PageReadsTwoBooleans
        && (!('playerAdDisplayResponse' in Content) || (Explicit as Json)['postRoll'] === true)

      expect(IsSeoraksanEndpoint(Text), Text).toBe(Expected)
      if (!Expected) continue
      Accepted += 1

      // Blocking an accepted reply leaves the page reading "no ads", and changes nothing else.
      const Blocked = SeoraksanEndpointBlock(JSON.parse(Text) as SeoraksanEndpoint | SeoraksanAliasedEndpoint)

      expect(PageReadsAdFlags(Blocked.content as Json), Text).toEqual([false, false])
      for (const Path of ChangedPaths(JSON.parse(Text), Blocked)) {
        expect(PageFlagPaths(Content), Text).toContain(Path)
      }
    }
  }

  // The 4 explicit flag pairs against every livePlaybackJson value, plus the 4 aliased pairs on
  // their own.
  expect(Accepted).toBe(4 * AliasedChoices.length + 4)
})