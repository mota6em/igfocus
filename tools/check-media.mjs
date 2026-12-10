import { build } from 'esbuild';

/*
 * Drives the media suite's logic against the response shapes Instagram
 * actually serves — run it with `npm run check:media`.
 *
 * Every failure this guards against is a silent one. A candidate list read in
 * the wrong order saves the 240px thumbnail and calls it high resolution. A
 * carousel child that doesn't inherit its post's shortcode saves under a name
 * nobody can find again. A story timeline that picks up someone else's items
 * downloads the wrong account's day. None of that throws; it just quietly
 * produces the wrong file.
 */

const bundle = await build({
  entryPoints: ['src/config/media.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
});

const {
  MAX_ASSETS,
  assetsForPath,
  audioName,
  avatarFromUser,
  avatarName,
  avatarSize,
  avatarUrl,
  harvestAvatars,
  widestAvatar,
  bestCandidate,
  byTime,
  codeFromHref,
  extensionOf,
  fileName,
  harvest,
  isSafeFilename,
  isSavableUrl,
  isStoryPath,
  matchByUrl,
  mergeAssets,
  ownerFromPath,
  safeName,
  stampOf,
  urlStem,
} = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);

let failures = 0;

function report(passed, label, note = '') {
  if (!passed) failures += 1;
  console.log(`${passed ? '  ok  ' : '  FAIL'} ${label}${note}`);
}

const CDN = 'https://scontent-lhr8-1.cdninstagram.com/v/t51.2885-15';
const SIG = '?stp=dst-jpg&_nc_ht=scontent-lhr8-1.cdninstagram.com&oh=00_AF&oe=66B0';

/** Instagram's candidate lists arrive largest-first, smallest-first and mixed. */
function candidates(name, sizes) {
  return sizes.map(([width, height]) => ({
    url: `${CDN}/${name}_${width}x${height}.jpg${SIG}`,
    width,
    height,
  }));
}

console.log('\npicking the full-resolution file');

{
  const list = candidates('a', [
    [1080, 1350],
    [640, 800],
    [240, 300],
  ]);
  report(bestCandidate(list).width === 1080, 'largest wins when the list is largest-first');
  report(bestCandidate([...list].reverse()).width === 1080, '…and when it is smallest-first');
  report(bestCandidate([]) === null, 'an empty list has no answer');
  report(
    bestCandidate([{ url: '', width: 9999, height: 9999 }, ...list]).width === 1080,
    'an entry with no url never wins',
  );
  report(
    bestCandidate([{ url: 'x', width: 0, height: 0 }]).url === 'x',
    'a single sizeless entry is still an answer',
  );
}

console.log('\nharvesting a response');

const timeline = {
  data: {
    xdt_api__v1__feed__timeline__connection: {
      edges: [
        {
          node: {
            media: {
              pk: '3400000000000000001',
              id: '3400000000000000001_17841400000000000',
              code: 'C9xAbCdEfGh',
              taken_at: 1_720_000_000,
              user: { username: 'natgeo', pk: '787132' },
              image_versions2: {
                candidates: candidates('post', [
                  [640, 800],
                  [1080, 1350],
                  [320, 400],
                ]),
              },
            },
          },
        },
        {
          node: {
            media: {
              pk: '3400000000000000002',
              code: 'C9xReelXyz',
              taken_at: 1_720_003_600,
              user: { username: 'sombr' },
              image_versions2: { candidates: candidates('cover', [[1080, 1920]]) },
              video_versions: [
                { type: 101, url: `${CDN}/reel_low.mp4${SIG}`, width: 480, height: 852 },
                { type: 102, url: `${CDN}/reel_high.mp4${SIG}`, width: 1080, height: 1920 },
              ],
            },
          },
        },
        {
          node: {
            media: {
              pk: '3400000000000000003',
              code: 'C9xCarousel',
              taken_at: 1_720_007_200,
              user: { username: 'kew.gardens' },
              carousel_media: [
                {
                  pk: '3400000000000000003_1',
                  image_versions2: { candidates: candidates('one', [[1080, 1080]]) },
                },
                {
                  pk: '3400000000000000003_2',
                  image_versions2: { candidates: candidates('two', [[1440, 1440]]) },
                },
                {
                  pk: '3400000000000000003_3',
                  video_versions: [
                    { url: `${CDN}/three.mp4${SIG}`, width: 1080, height: 1080 },
                  ],
                },
              ],
            },
          },
        },
      ],
    },
  },
};

{
  const assets = harvest(timeline);
  report(assets.length === 5, 'every item in a timeline is found', ` (${assets.length})`);

  const photo = assets.find((asset) => asset.code === 'C9xAbCdEfGh');
  report(photo.width === 1080 && photo.kind === 'image', 'a photo is saved at its largest size');
  report(photo.owner === 'natgeo', 'the account that posted it comes from the media wrapper');
  report(photo.takenAt === 1_720_000_000, 'the post time comes with it');

  const reel = assets.find((asset) => asset.code === 'C9xReelXyz');
  report(reel.kind === 'video', 'a Reel is saved as its video, not its cover image');
  report(reel.url.includes('reel_high'), 'the largest encode wins over the low one');

  const carousel = assets.filter((asset) => asset.code === 'C9xCarousel');
  report(carousel.length === 3, 'every slide of a carousel is found', ` (${carousel.length})`);
  report(
    carousel.every((asset) => asset.owner === 'kew.gardens' && asset.takenAt === 1_720_007_200),
    'slides inherit the shortcode, account and time of the post around them',
  );
  report(
    carousel.filter((asset) => asset.kind === 'video').length === 1,
    'a video slide in a photo carousel is still a video',
  );
  report(
    assets.every((asset) => asset.story === false),
    'nothing in a timeline is marked as a story',
  );
}

const stories = {
  data: {
    xdt_api__v1__feed__reels_media__connection: {
      edges: [
        {
          node: {
            id: 'reel:787132',
            user: { username: 'natgeo' },
            expiring_at: 1_720_090_000,
            items: [
              {
                pk: 'story_1',
                taken_at: 1_720_010_000,
                image_versions2: { candidates: candidates('s1', [[1080, 1920]]) },
              },
              {
                pk: 'story_2',
                taken_at: 1_720_020_000,
                image_versions2: { candidates: candidates('s2cover', [[1080, 1920]]) },
                video_versions: [{ url: `${CDN}/s2.mp4${SIG}`, width: 1080, height: 1920 }],
              },
              {
                pk: 'story_3',
                taken_at: 1_720_005_000,
                image_versions2: { candidates: candidates('s3', [[1080, 1920]]) },
              },
            ],
          },
        },
        {
          node: {
            id: 'reel:99',
            user: { username: 'someoneelse' },
            expiring_at: 1_720_090_000,
            items: [
              {
                pk: 'other_1',
                taken_at: 1_720_011_000,
                image_versions2: { candidates: candidates('o1', [[1080, 1920]]) },
              },
            ],
          },
        },
      ],
    },
  },
};

{
  const assets = harvest(stories);
  report(assets.length === 4, 'every story item is found', ` (${assets.length})`);
  report(
    assets.every((asset) => asset.story === true),
    'items under a reels_media key are marked as stories',
  );
  report(
    assets.find((asset) => asset.key === 'story_1').owner === 'natgeo',
    'a story item inherits the account whose reel it is in',
  );

  const mine = assetsForPath(assets, '/stories/natgeo/3400000000000000001/');
  report(mine.length === 3, 'a story timeline is only that account', ` (${mine.length})`);
  report(
    mine.map((asset) => asset.key).join() === 'story_3,story_1,story_2',
    'and it comes back in the order it was posted',
  );

  const highlight = assetsForPath(assets, '/stories/highlights/17900000000000000/');
  report(
    highlight.length === 4,
    'a highlight has no account in its URL, so everything known is offered',
  );
}

{
  // The legacy web shape, still served on shortcode pages.
  const legacy = {
    graphql: {
      shortcode_media: {
        id: '3300000000000000001',
        shortcode: 'B7legacy',
        taken_at_timestamp: 1_600_000_000,
        owner: { username: 'oldschool' },
        dimensions: { width: 1080, height: 1080 },
        display_url: `${CDN}/legacy.jpg${SIG}`,
        display_resources: candidates('legacy', [
          [640, 640],
          [1080, 1080],
        ]),
        video_url: `${CDN}/legacy.mp4${SIG}`,
      },
    },
  };
  const [asset] = harvest(legacy);
  report(asset.kind === 'video' && asset.url.includes('legacy.mp4'), 'the legacy shape is read too');
  report(asset.code === 'B7legacy', 'a shortcode is as good as a code');
  report(asset.owner === 'oldschool', 'an owner is as good as a user');
  report(asset.takenAt === 1_600_000_000, 'taken_at_timestamp is as good as taken_at');
}

console.log('\nwhat harvesting must not do');

{
  report(harvest(null).length === 0, 'null is not a response');
  report(harvest('a string').length === 0, 'neither is a string');
  report(harvest({}).length === 0, 'nor an empty object');
  report(harvest({ status: 'ok' }).length === 0, 'nor one with no media in it');

  const profileOnly = {
    user: {
      username: 'someone',
      profile_pic_url: `${CDN}/avatar.jpg${SIG}`,
      hd_profile_pic_url_info: { url: `${CDN}/avatar_hd.jpg${SIG}`, width: 320, height: 320 },
    },
  };
  report(harvest(profileOnly).length === 0, 'a profile picture is not a download');

  const cyclic = { user: { username: 'loop' }, items: [] };
  cyclic.items.push(cyclic);
  cyclic.items.push({
    pk: 'inside_a_cycle',
    image_versions2: { candidates: candidates('c', [[1080, 1080]]) },
  });
  report(harvest(cyclic).length === 1, 'a cycle terminates and still yields what was in it');

  const deep = { a: { b: { c: { d: { e: { f: { g: { h: {} } } } } } } } };
  let node = deep.a.b.c.d.e.f.g.h;
  for (let depth = 0; depth < 40; depth += 1) {
    node.next = {};
    node = node.next;
  }
  node.pk = 'too_deep';
  node.image_versions2 = { candidates: candidates('deep', [[1080, 1080]]) };
  report(harvest(deep).length === 0, 'a payload nested past the depth cap is abandoned, not chased');

  const flood = {
    items: Array.from({ length: MAX_ASSETS + 120 }, (_, index) => ({
      pk: `flood_${index}`,
      image_versions2: { candidates: candidates(`f${index}`, [[1080, 1080]]) },
    })),
  };
  report(harvest(flood).length <= MAX_ASSETS, `a flood stops at ${MAX_ASSETS}`);
}

console.log('\nnaming the file');

{
  const asset = {
    key: '3400000000000000001',
    kind: 'image',
    url: `${CDN}/post_1080x1350.jpg${SIG}`,
    width: 1080,
    height: 1350,
    owner: 'natgeo',
    code: 'C9xAbCdEfGh',
    takenAt: 1_720_000_000,
    story: false,
  };
  report(
    fileName(asset) === `IGFocus/natgeo/${stampOf(asset.takenAt)}_C9xAbCdEfGh.jpg`,
    'a saved photo is named by account, date and shortcode',
    ` (${fileName(asset)})`,
  );
  report(fileName(asset, 3).includes('_04.'), 'a batch numbers its files from one');
  report(audioName({ ...asset, kind: 'video', url: `${CDN}/a.mp4` }).endsWith('.mp3'), 'audio is named .mp3');
  report(
    fileName({ ...asset, url: `${CDN}/a.mp4${SIG}`, kind: 'video' }).endsWith('.mp4'),
    'a video keeps its own extension',
  );
  report(
    fileName({ ...asset, url: 'https://x/y', kind: 'video' }).endsWith('.mp4'),
    'a URL with no extension falls back to the kind',
  );
  report(
    fileName({ ...asset, url: `${CDN}/a.php?x=.jpg`, kind: 'image' }).endsWith('.jpg'),
    'a query string is never mistaken for an extension',
  );
  report(
    fileName({ ...asset, owner: '', code: '', takenAt: 0 }) ===
      'IGFocus/instagram/3400000000000000001.jpg',
    'nothing known still produces a usable name',
    ` (${fileName({ ...asset, owner: '', code: '', takenAt: 0 })})`,
  );
}

{
  report(safeName('../../etc/passwd') === 'etcpasswd', 'a path can never climb out of the folder');
  report(safeName('a/b\\c:d*e?f"g<h>i|j') === 'abcdefghij', 'every character Chrome refuses is dropped');
  report(safeName('  spaced  out  ') === 'spaced_out', 'whitespace becomes an underscore');
  report(safeName('...') === 'instagram', 'a name made of nothing falls back');
  report(safeName('', 'media') === 'media', 'an empty name takes the fallback it was given');
  report(safeName('ناصر').length > 0, 'a non-Latin handle survives intact');
  report(safeName('x'.repeat(200)).length === 60, 'a very long name is cut to 60');
  report(!safeName('a bc').includes(' '), 'control characters are stripped');
}

{
  report(stampOf(1_720_000_000) === stampOf(1_720_000_000_000), 'seconds and milliseconds agree');
  report(stampOf(0) === '' && stampOf(-1) === '' && stampOf(NaN) === '', 'no time means no stamp');
}

console.log('\nfinding what is on screen');

{
  report(codeFromHref('/p/C9xAbCdEfGh/') === 'C9xAbCdEfGh', 'a post link carries its shortcode');
  report(codeFromHref('/reel/C9xReel_-1/') === 'C9xReel_-1', 'so does a reel link');
  report(codeFromHref('https://www.instagram.com/p/AbC/?img_index=2') === 'AbC', 'so does a full URL');
  report(codeFromHref('/natgeo/') === '', 'a profile link carries none');
  report(ownerFromPath('/stories/natgeo/123/') === 'natgeo', 'a story URL names the account');
  report(ownerFromPath('/stories/highlights/123/') === '', 'a highlight URL does not');
  report(isStoryPath('/stories/highlights/1/') && !isStoryPath('/p/AbC/'), 'story paths are told apart');
}

{
  const signed = `${CDN}/449158461_1234_5678_n.jpg?_nc_cat=1&oh=AAA&oe=111`;
  const resigned = `${CDN}/449158461_1234_5678_n.jpg?_nc_cat=1&oh=BBB&oe=222`;
  const smaller = `${CDN}/s640x640/449158461_1234_5678_n.jpg?oh=CCC`;
  report(urlStem(signed) === urlStem(resigned), 'a re-signed URL is the same file');
  report(urlStem(signed) === urlStem(smaller), 'so is the same file served at another size');
  report(urlStem(signed) !== urlStem(`${CDN}/449158999_1234_5678_n.jpg`), 'a different file is not');

  const assets = [
    { key: 'a', kind: 'image', url: signed, width: 1080, height: 1080, owner: '', code: '', takenAt: 0, story: false },
  ];
  report(matchByUrl(assets, resigned)?.key === 'a', 'the catalog is found through a new signature');
  report(
    matchByUrl(assets, smaller)?.key === 'a',
    'the small copy on screen finds the full-resolution one',
  );
  report(matchByUrl(assets, '') === null, 'nothing on screen matches nothing');
  report(matchByUrl([], signed) === null, 'an empty catalog matches nothing');
}

console.log('\nthe catalog');

{
  const catalog = new Map();
  const small = { key: 'k', kind: 'image', url: 'a', width: 640, height: 640, owner: '', code: '', takenAt: 0, story: false };
  const large = { ...small, url: 'b', width: 1080, height: 1080 };

  report(mergeAssets(catalog, [small]).length === 1, 'a new asset is added');
  report(mergeAssets(catalog, [small]).length === 0, 'the same asset again is not');
  report(mergeAssets(catalog, [large]).length === 1, 'a larger copy replaces the smaller one');
  report(catalog.get('image:k').width === 1080, '…and the catalog keeps the larger');
  report(mergeAssets(catalog, [small]).length === 0, 'a smaller copy never replaces a larger one');
  report(
    mergeAssets(catalog, [{ ...small, kind: 'video' }]).length === 1,
    'the same id in the other kind is a different asset',
  );
}

{
  const assets = harvest(timeline);
  const one = assetsForPath(assets, '/p/C9xCarousel/');
  report(one.length === 3, 'one post page offers exactly that post', ` (${one.length})`);
  report(assetsForPath(assets, '/explore/').length === 0, 'a page with no media offers nothing');
  report(assetsForPath([], '/stories/natgeo/1/').length === 0, 'an empty catalog offers nothing');
}

{
  const shuffled = [
    { takenAt: 30, key: 'c' },
    { takenAt: 10, key: 'a' },
    { takenAt: 20, key: 'b' },
  ];
  report(byTime(shuffled).map((asset) => asset.key).join() === 'a,b,c', 'a timeline sorts by time');
  report(shuffled[0].key === 'c', 'and sorting does not disturb the original');
}

console.log('\nwhat the background will agree to save');

{
  report(isSavableUrl(`${CDN}/a.jpg`), "Instagram's CDN is allowed");
  report(isSavableUrl('https://scontent.xx.fbcdn.net/v/a.mp4'), 'so is fbcdn');
  report(isSavableUrl('https://www.instagram.com/a.jpg'), 'so is instagram.com itself');
  report(!isSavableUrl('https://evil.example.com/a.jpg'), 'nowhere else is');
  report(
    !isSavableUrl('https://evil.example.com/?x=cdninstagram.com/'),
    'and neither is somewhere else wearing the name in its query string',
  );
  report(!isSavableUrl('http://scontent.cdninstagram.com/a.jpg'), 'plain http is refused');
  report(!isSavableUrl('file:///etc/passwd'), 'a file URL is refused');
  report(!isSavableUrl('javascript:alert(1)'), 'so is a javascript URL');
  report(!isSavableUrl(''), 'so is nothing at all');

  report(isSafeFilename('IGFocus/natgeo/2024-07-03_C9x.jpg'), 'a normal name is fine');
  report(!isSafeFilename('../../../etc/passwd'), 'a name that climbs out is refused');
  report(!isSafeFilename('IGFocus/../../x.jpg'), 'including one that climbs out halfway through');
  report(!isSafeFilename('/etc/passwd'), 'an absolute path is refused');
  report(!isSafeFilename('C:\\Windows\\x.jpg'), 'so is a drive letter');
  report(!isSafeFilename(''), 'so is an empty name');
  report(!isSafeFilename('x'.repeat(400)), 'so is an absurdly long one');
}

/* ── Profile pictures ──────────────────────────────────────────────────────
 *
 * The avatar in the page is a crop the CDN made — `/s150x150/` in the path —
 * and the original upload is the same URL with the crop segments taken out.
 * Getting this wrong is silent in the worst way: an over-eager filter mangles
 * the path and the download 404s, a shy one saves a 150px thumbnail and calls
 * it a profile picture.
 */

console.log('\nprofile pictures');

const AV = 'https://scontent.cdninstagram.com/v/t51.2885-19';

{
  report(
    avatarUrl(`${AV}/s150x150/487_n.jpg?oh=AAA&oe=BBB`) === `${AV}/487_n.jpg?oh=AAA&oe=BBB`,
    'the size crop comes out of the path',
  );
  report(
    avatarUrl(`${AV}/c0.30.240.240a/s320x320/487_n.jpg?x=1`) === `${AV}/487_n.jpg?x=1`,
    'and so does the square crop beside it',
  );
  report(
    avatarUrl(`${AV}/487_n.jpg?oh=AAA`) === `${AV}/487_n.jpg?oh=AAA`,
    'a URL with no crop in it is passed through untouched',
  );
  report(
    avatarUrl(`${AV}/s150x150/487_n.jpg?oh=AAA`).includes('oh=AAA'),
    'the signature the CDN checks is left alone',
  );
  report(avatarUrl('') === '' && avatarUrl('not a url') === '', 'nothing is not a URL');
  report(
    isSavableUrl(avatarUrl(`${AV}/s150x150/487_n.jpg?oh=AAA`)),
    'and what comes out is still something the background will download',
  );
}

{
  const name = avatarName('natgeo', 1_720_000_000);
  report(name === 'IGFocus/natgeo/2024-07-03_profile.jpg', 'the file is dated and named', ` (${name})`);
  report(isSafeFilename(avatarName('../../etc/passwd')), 'a hostile handle cannot escape the folder');
  report(avatarName('').includes('profile'), 'an unknown account still gets a name');
}


console.log('\nthe original profile picture');

{
  const PIC = 'https://scontent-ams2-1.cdninstagram.com/v/t51.2885-19/4467_n.jpg';
  report(avatarSize(`${PIC}?stp=dst-jpg_s150x150_tt6&_nc_ht=x&oh=00_A`) === 150, 'the size is read from the signed stp parameter');
  report(avatarSize(`${PIC}?stp=dst-jpg_e0_s320x320&oh=00_A`) === 320, 'wherever it sits in stp');
  report(avatarSize('https://scontent.cdninstagram.com/v/t51.2885-19/s150x150/4467_n.jpg?oh=A') === 150, 'or in the old path form');
  report(avatarSize(`${PIC}?oh=00_A&oe=6750ABCD`) === 0, 'and an address that names no size says so');

  const user = {
    username: 'natgeo',
    pk: '787132',
    profile_pic_url: `${PIC}?stp=dst-jpg_s150x150&oh=THUMB`,
    profile_pic_url_hd: `${PIC}?stp=dst-jpg_s320x320&oh=MID`,
    hd_profile_pic_versions: [
      { url: `${PIC}?stp=dst-jpg_s320x320&oh=V320`, width: 320, height: 320 },
      { url: `${PIC}?stp=dst-jpg_s640x640&oh=V640`, width: 640, height: 640 },
    ],
    hd_profile_pic_url_info: { url: `${PIC}?oh=ORIGINAL`, width: 1080, height: 1080 },
  };
  const best = avatarFromUser(user);
  report(best?.url.endsWith('oh=ORIGINAL') && best.width === 1080, 'the original wins over every scaled copy', ` (${JSON.stringify(best)})`);
  const noInfo = avatarFromUser({ ...user, hd_profile_pic_url_info: undefined });
  report(noInfo?.width === 640, 'without it, the widest scaled copy', ` (${JSON.stringify(noInfo)})`);
  const webOnly = avatarFromUser({ profile_pic_url: user.profile_pic_url, profile_pic_url_hd: user.profile_pic_url_hd });
  report(webOnly?.width === 320 && webOnly.url.endsWith('oh=MID'), 'web_profile_info alone gives the 320px one');
  const unsized = avatarFromUser({ hd_profile_pic_url_info: { url: `${PIC}?oh=ORIGINAL` } });
  report(unsized?.width === 1080, 'an original with no stated size counts as the full 1080px');
  report(avatarFromUser({ hd_profile_pic_url_info: { url: 'https://evil.example/x.jpg', width: 4000 } }) === null, 'an address off Instagram’s CDN is never taken');
  report(avatarFromUser(null) === null && avatarFromUser('x') === null, 'nothing in, nothing out');

  report(widestAvatar(null, { url: 'a', width: 320 }, undefined, { url: 'b', width: 1080 })?.url === 'b', 'the widest of several finds wins');
  report(widestAvatar({ url: 'a', width: 320 }, { url: 'b', width: 320 })?.url === 'a', 'and a tie keeps the first');
  report(widestAvatar() === null, 'no finds, no picture');

  // The shape Instagram's profile page query answers with, nested deep.
  const query = {
    data: {
      user: user,
      xdt_api__v1__feed__user_timeline_graphql_connection: {
        edges: [{ node: { owner: { username: 'natgeo', profile_pic_url: user.profile_pic_url, id: '787132' } } }],
      },
      xdt_viewer: { user: { username: 'me.myself', id: '1', profile_pic_url: `${PIC}?stp=s150x150&oh=ME` } },
    },
  };
  const found = harvestAvatars(query);
  const nat = found.find((one) => one.username === 'natgeo');
  report(nat?.width === 1080 && nat.id === '787132', 'the profile query yields the account’s original and its id', ` (${JSON.stringify(nat)})`);
  report(found.length === 2 && found.some((one) => one.username === 'me.myself'), 'one entry per account, the widest kept');
  const upper = harvestAvatars({ user: { ...user, username: 'NatGeo' } });
  report(upper[0]?.username === 'natgeo', 'usernames are matched without case');
  report(harvestAvatars({ user: { username: 'a"b', hd_profile_pic_url_info: user.hd_profile_pic_url_info } }).length === 0, 'a username Instagram could never issue is ignored');
  let deep = {};
  const root = deep;
  for (let i = 0; i < 100_000; i += 1) deep = deep.next = {};
  const started = Date.now();
  harvestAvatars(root);
  report(Date.now() - started < 500, 'a huge payload costs a bounded amount of work');
}

console.log(
  failures === 0
    ? '\nall checks passed\n'
    : `\n${failures} check${failures === 1 ? '' : 's'} failed\n`,
);
process.exit(failures === 0 ? 0 : 1);
