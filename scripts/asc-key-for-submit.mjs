// Expo で、このアプリ（bundleId）の TestFlight 送信用（EAS Submit）に App Store Connect の鍵が選ばれているか確かめ、
// 選ばれていなければ、アプリの持ち主（チーム）にある鍵を1つ選ぶ。鍵の中身は読まない・表示しない。
// 使い方: EXPO_TOKEN=... node scripts/asc-key-for-submit.mjs @tatsunaris-team/oshi-kinenbi jp.oshikinenbi.app [鍵の名前]
const [fullName, bundleId, wantName] = process.argv.slice(2);
const token = process.env.EXPO_TOKEN;
if (!fullName || !bundleId || !token) throw new Error('usage: EXPO_TOKEN=... node asc-key-for-submit.mjs @owner/slug bundleId [keyName]');

async function gql(query, variables) {
  const res = await fetch('https://api.expo.dev/graphql', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ query, variables }),
  });
  const j = await res.json();
  if (j.errors?.length) throw new Error('Expo API: ' + j.errors.map((e) => e.message).join(' / '));
  return j.data;
}

const tail = (s) => (s ? `…${String(s).slice(-4)}` : '?');

const data = await gql(
  `query ($fullName: String!) {
    app { byFullName(fullName: $fullName) {
      id
      ownerAccount { name appStoreConnectApiKeysPaginated(first: 50) { edges { node { id name keyIdentifier } } } }
      iosAppCredentials { id appleAppIdentifier { bundleIdentifier } appStoreConnectApiKeyForSubmissions { id name keyIdentifier } }
    } }
  }`,
  { fullName },
);
const app = data.app.byFullName;
const creds = app.iosAppCredentials.find((c) => c.appleAppIdentifier?.bundleIdentifier === bundleId);
if (!creds) throw new Error(`${bundleId} の iOS の設定が Expo に見つかりません`);
const current = creds.appStoreConnectApiKeyForSubmissions;
if (current) {
  console.log(`すでに送信用の鍵が選ばれています: 名前「${current.name ?? ''}」 キーID ${tail(current.keyIdentifier)}`);
  process.exit(0);
}
const keys = app.ownerAccount.appStoreConnectApiKeysPaginated.edges.map((e) => e.node);
console.log(`アカウント「${app.ownerAccount.name}」の鍵: ${keys.length}個 ${keys.map((k) => `「${k.name ?? ''}」${tail(k.keyIdentifier)}`).join(', ')}`);
let pick = keys.length === 1 ? keys[0] : undefined;
if (!pick && wantName) {
  const named = keys.filter((k) => k.name === wantName);
  if (named.length === 1) pick = named[0];
}
if (!pick) throw new Error(keys.length ? '鍵が複数あり、どれを選ぶか決められません（止めます）' : 'アカウントに鍵がありません（止めます）');
await gql(
  `mutation ($id: ID!, $key: ID!) { iosAppCredentials { setAppStoreConnectApiKeyForSubmissions(id: $id, ascApiKeyId: $key) { id appStoreConnectApiKeyForSubmissions { id } } } }`,
  { id: creds.id, key: pick.id },
);
const check = await gql(
  `query ($fullName: String!) { app { byFullName(fullName: $fullName) { iosAppCredentials { appleAppIdentifier { bundleIdentifier } appStoreConnectApiKeyForSubmissions { id } } } } }`,
  { fullName },
);
const ok = check.app.byFullName.iosAppCredentials.find((c) => c.appleAppIdentifier?.bundleIdentifier === bundleId)?.appStoreConnectApiKeyForSubmissions?.id === pick.id;
if (!ok) throw new Error('鍵を選んだあとの確認が合いません（止めます）');
console.log(`送信用に鍵「${pick.name ?? ''}」${tail(pick.keyIdentifier)} を選びました`);
