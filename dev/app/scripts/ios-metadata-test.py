import importlib.util
import json
import pathlib
import unittest


SCRIPT = pathlib.Path(__file__).with_name('ios-metadata.py')


def load():
    spec = importlib.util.spec_from_file_location('ios_metadata', SCRIPT)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class MetadataSafetyTests(unittest.TestCase):
    def test_localized_listing_creates_and_updates_only_the_requested_locale(self):
        m = load()
        kind = 'appStoreVersionLocalizations'
        resources = {
            'english': {'type': kind, 'id': 'english', 'attributes': {'locale': 'en-US', 'description': 'Keep this'}},
        }
        calls = []
        def api(method, path, body=None):
            calls.append((method, path))
            if method == 'GET' and path.startswith('/v1/appStoreVersions/'):
                return {'data': list(resources.values())}
            if method == 'POST':
                self.assertEqual(body['data']['relationships']['appStoreVersion']['data']['id'], 'draft')
                resources['spanish'] = dict(body['data'], id='spanish')
                return {'data': resources['spanish']}
            rid = path.rsplit('/', 1)[-1]
            if method == 'PATCH':
                resources[rid]['attributes'].update(body['data']['attributes'])
            return {'data': resources[rid]}
        for description in ('Juega', 'Juega con amigos', 'Juega con amigos'):
            m.sync_locale(api, 'appStoreVersions', 'draft', kind, 'es-MX', {'description': description})
        self.assertEqual(resources['spanish']['attributes']['description'], 'Juega con amigos')
        self.assertEqual(resources['english']['attributes']['description'], 'Keep this')
        mutations = [method for method, path in calls if method != 'GET']
        self.assertEqual(mutations, ['POST', 'PATCH'])

    def test_existing_different_values_are_not_overwritten(self):
        m = load()
        existing = {'description': 'Existing owner copy', 'keywords': '', 'supportUrl': None}
        changes, same, skipped = m.missing_fields(existing, {
            'description': 'New copy', 'keywords': 'number,game', 'supportUrl': 'https://example.test/'})
        self.assertEqual(changes, {'keywords': 'number,game', 'supportUrl': 'https://example.test/'})
        self.assertEqual(same, [])
        self.assertEqual(skipped, ['description'])

    def test_exact_values_are_idempotent(self):
        m = load()
        self.assertEqual(m.missing_fields({'subtitle': 'Hello'}, {'subtitle': 'Hello'}), ({}, ['subtitle'], []))

    def test_unique_selection_rejects_missing_or_ambiguous(self):
        m = load()
        with self.assertRaises(m.SafetyError):
            m.unique([], 'localization')
        with self.assertRaises(m.SafetyError):
            m.unique([{'id': 'a'}, {'id': 'b'}], 'localization')

    def test_pagination_rejects_foreign_hosts_before_request(self):
        m = load()
        requests = []
        def fake(method, path, body=None):
            requests.append(path)
            return {'data': [], 'links': {'next': 'https://evil.example/v1/apps'}}
        with self.assertRaises(m.SafetyError):
            m.pages(fake, '/v1/apps/6835591902/builds')
        self.assertEqual(len(requests), 1)

    def test_pagination_collects_multiple_apple_pages(self):
        m = load()
        def fake(method, path, body=None):
            if 'cursor=' not in path:
                return {'data': [{'id': 'a'}], 'links': {'next': 'https://api.appstoreconnect.apple.com/v1/a?cursor=2'}}
            return {'data': [{'id': 'b'}], 'links': {}}
        self.assertEqual([x['id'] for x in m.pages(fake, '/v1/a')], ['a', 'b'])

    def test_only_requested_ios_build_can_be_selected(self):
        m = load()
        rows = [{'id': 'ios', 'attributes': {'version': '12', 'processingState': 'VALID', 'expired': False}},
                {'id': 'mac', 'attributes': {'version': '12', 'processingState': 'VALID', 'expired': False}}]
        def platform(build):
            return 'IOS' if build['id'] == 'ios' else 'MAC_OS'
        self.assertEqual(m.select_build(rows, '12', platform)['id'], 'ios')
        with self.assertRaises(m.SafetyError):
            m.select_build(rows, '11', platform)
        with self.assertRaises(m.SafetyError):
            m.select_build(rows, '12', lambda _: 'IOS')

    def test_invalid_processing_or_expired_build_is_rejected(self):
        m = load()
        rows = [{'id': 'a', 'attributes': {'version': '12', 'processingState': 'PROCESSING', 'expired': False}}]
        with self.assertRaises(m.SafetyError):
            m.select_build(rows, '12', lambda _: 'IOS')
        rows[0]['attributes'].update(processingState='VALID', expired=True)
        with self.assertRaises(m.SafetyError):
            m.select_build(rows, '12', lambda _: 'IOS')

    def test_full_sync_does_not_overwrite_and_is_idempotent(self):
        m = load()
        def resource(kind, rid, attrs):
            return {'type': kind, 'id': rid, 'attributes': attrs}
        records = {
            ('apps', m.APP): resource('apps', m.APP, {'bundleId': 'com.highandlow.game'}),
            ('appStoreVersions', 'ver'): resource('appStoreVersions', 'ver', {'platform': 'IOS', 'appVersionState': 'PREPARE_FOR_SUBMISSION'}),
            ('appInfos', 'info'): resource('appInfos', 'info', {'appStoreState': 'PREPARE_FOR_SUBMISSION'}),
            ('appStoreVersionLocalizations', 'vl'): resource('appStoreVersionLocalizations', 'vl', {'locale': 'en-US', **{k: None for k in m.VERSION}}),
            ('appInfoLocalizations', 'il'): resource('appInfoLocalizations', 'il', {'locale': 'en-US', **{k: None for k in m.INFO}}),
            ('builds', 'build'): resource('builds', 'build', {'version': '12', 'processingState': 'VALID', 'expired': False}),
            ('betaBuildLocalizations', 'bl'): resource('betaBuildLocalizations', 'bl', {'locale': 'en-US', 'whatsNew': None}),
        }
        records['appStoreVersionLocalizations', 'vl']['attributes']['description'] = 'Existing owner text'
        calls = []
        def fake(method, path, body=None):
            clean = path.split('?')[0]
            calls.append((method, clean, body))
            if method == 'PATCH':
                _, _, kind, rid = clean.split('/')
                records[kind, rid]['attributes'].update(body['data']['attributes'])
                return {}
            if clean == '/v1/apps/' + m.APP + '/appStoreVersions':
                return {'data': [records['appStoreVersions', 'ver']]}
            if clean == '/v1/apps/' + m.APP + '/appInfos':
                return {'data': [records['appInfos', 'info']]}
            if clean == '/v1/appStoreVersions/ver/appStoreVersionLocalizations':
                return {'data': [records['appStoreVersionLocalizations', 'vl']]}
            if clean == '/v1/appInfos/info/appInfoLocalizations':
                return {'data': [records['appInfoLocalizations', 'il']]}
            if clean == '/v1/builds':
                return {'data': [records['builds', 'build']]}
            if clean == '/v1/builds/build/preReleaseVersion':
                return {'data': resource('preReleaseVersions', 'pr', {'platform': 'IOS'})}
            if clean == '/v1/builds/build/betaBuildLocalizations':
                return {'data': [records['betaBuildLocalizations', 'bl']]}
            _, _, kind, rid = clean.split('/')
            return {'data': records[kind, rid]}
        m.run(fake, '12')
        self.assertEqual(records['appStoreVersionLocalizations', 'vl']['attributes']['description'], 'Existing owner text')
        self.assertEqual(records['betaBuildLocalizations', 'bl']['attributes']['whatsNew'], m.BETA['whatsNew'])
        writes = [call for call in calls if call[0] != 'GET']
        self.assertEqual(len(writes), 3)
        calls.clear()
        m.run(fake, '12')
        self.assertFalse([call for call in calls if call[0] != 'GET'])

    def test_store_texts_fit_apples_limits(self):
        # Apple counts keywords in bytes, so Japanese, Korean and accented letters cost more than one.
        catalog = json.loads((pathlib.Path(__file__).resolve().parents[2] / 'store/apple-localizations.json').read_text(encoding='utf8'))
        texts = {'en-US': {**load().VERSION, **load().INFO}, **catalog}
        too_long = [f'{locale} {field}: {size} of {limit}' for locale, copy in texts.items()
                    for field, limit, size in (('keywords', 100, len(copy['keywords'].encode('utf8'))),
                                               ('subtitle', 30, len(copy['subtitle'])),
                                               ('description', 4000, len(copy['description'])))
                    if size > limit]
        self.assertEqual(too_long, [])

if __name__ == '__main__':
    unittest.main()
