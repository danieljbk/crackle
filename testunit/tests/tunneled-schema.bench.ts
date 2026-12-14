import { describe, test } from 'vitest'

import { IsSeoraksanEndpoint } from '../../userscript/source/tunneled-schema.js'

// IsSeoraksanEndpoint runs on every JSON reply that passes through the Uint8Array hook and
// rejects almost all of them: a page view carries one Seoraksan reply among several others.
// The rejected replies are therefore the path whose cost matters.
//
// The replies below are sized like the ones captured on a live page: live detail is about 2 KB
// with some 55 fields, live playback about 6 KB, most of it one string holding escaped JSON.
let Reply = (Content: unknown) => JSON.stringify({ 'code': 200, 'message': null, 'content': Content })

let Replies: Record<string, string> = {
	'Seoraksan with explicit flags': Reply({
		'playerAdDisplayResponse': { 'preRoll': true, 'midRoll': true, 'postRoll': true },
		'livePlaybackJson': null
	}),
	'Seoraksan with aliased flags': Reply({
		'livePlaybackJson': { 'liveId': true, 'chatChannelId': true }
	}),
	'live detail': Reply({
		'liveId': 12345678,
		'liveTitle': 'title '.repeat(8),
		'status': 'OPEN',
		'liveImageUrl': 'https://example.invalid/' + 'p'.repeat(120),
		'chatChannelId': 'N00000',
		'livePlaybackJson': null,
		'playbackLiveId': null,
		'adParameter': { 'tag': 'none' },
		'dab': false,
		'skipPreRollAd': false,
		...Object.fromEntries(Array.from({ length: 45 }, (UnusedValue, Index) => [
			`field${Index}`,
			Index % 3 === 0 ? null : Index % 3 === 1 ? false : `value-${Index}`.repeat(4)
		]))
	}),
	'live playback json': Reply({
		'playbackJson': JSON.stringify({
			'media': Array.from({ length: 12 }, (UnusedValue, Index) => ({
				'mediaId': `HLS${Index}`,
				'protocol': 'HLS',
				'path': 'https://example.invalid/' + 'p'.repeat(400)
			}))
		}),
		'playbackLiveId': 12345678,
		'pq': [],
		'tmp': true
	})
}

describe('IsSeoraksanEndpoint', () => {
	for (const [Name, Data] of Object.entries(Replies)) {
		test(Name, async ({ bench: Bench }) => {
			await Bench(Name, () => {
				IsSeoraksanEndpoint(Data)
			}).run({ time: 2_000 })
		})
	}
})