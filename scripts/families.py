"""Top-level genre families ("géneros generales") and keyword rules to assign every genre to one."""

# (label, hub genre in the data, colour, keywords). Keywords are matched against word-suffixes of the
# genre name first (in English the head noun is last: "pop punk" -> punk), then anywhere in the name.
FAMILIES = [
    ('Metal', 'metal', '#ff3b3b', ['metal', 'metalcore', 'deathcore', 'grindcore', 'doom', 'sludge', 'djent', 'thrash', 'stoner', 'nwobhm', 'black', 'death', 'grind', 'goregrind', 'power violence']),
    ('Rock', 'rock', '#ff8a1f', ['rock', 'indie', 'alternative', 'shoegaze', 'grunge', 'psych', 'psychedelic', 'garage', 'post-rock', 'britpop', 'rockabilly', 'surf', 'math rock', 'noise rock', 'dream pop', 'jangle pop', 'slowcore', 'madchester', 'neo-psychedelic', 'freakbeat', 'beat', 'krautrock', 'space rock', 'mod']),
    ('Punk', 'punk', '#ff2bd6', ['punk', 'hardcore', 'post-punk', 'post-hardcore', 'emo', 'screamo', 'oi', 'riot grrrl', 'crust', 'd-beat', 'straight edge', 'skate punk', 'midwest emo']),
    ('Pop', 'pop', '#ff6fb5', ['pop', 'k-pop', 'j-pop', 'c-pop', 'idol', 'synthpop', 'electropop', 'hyperpop', 'schlager', 'kayokyoku', 'boy band', 'girl group', 'teen pop', 'adult standards', 'mellow gold', 'soft rock', 'europop', 'dansband', 'city pop', 'anime', 'vocaloid', 'eurovision', 'cantopop', 'mandopop', 'opm', 'enka', 'trot', 'manele', 'chalga', 'arabesk', 'laiko', 'canzone', 'chanson', 'variete', 'mpb', 'levenslied', 'bolero', 'neo mellow']),
    ('Hip Hop', 'hip hop', '#ffd21f', ['hip hop', 'rap', 'trap', 'drill', 'grime', 'phonk', 'boom bap', 'crunk', 'horrorcore', 'g funk', 'gangster', 'hyphy', 'bounce', 'plugg', 'cloud', 'jerk', 'mumble', 'underground hip hop', 'turntablism', 'hip-hop']),
    ('R&B y Soul', 'r&b', '#c86bff', ['r&b', 'soul', 'funk', 'disco', 'motown', 'neo soul', 'quiet storm', 'new jack swing', 'boogie', 'doo-wop', 'northern soul', 'go-go', 'contemporary r&b', 'afrobeats']),
    ('Electrónica', 'edm', '#00f0ff', ['house', 'techno', 'trance', 'edm', 'dubstep', 'drum and bass', 'dnb', 'electro', 'electronica', 'electronic', 'idm', 'breakbeat', 'breaks', 'hardstyle', 'bass', 'chillwave', 'vaporwave', 'synthwave', 'dance', 'downtempo', 'lo-fi', 'beats', 'footwork', 'jungle', 'gabber', 'eurodance', 'big room', 'hardcore techno', 'uk garage', 'garage house', 'wave', 'chiptune', 'glitch', 'trip hop', 'future', 'complextro', 'moombahton', 'tech', 'rave', 'club', 'bassline', 'riddim', 'brostep', 'chillstep', 'darksynth', 'retrowave', 'nightcore', 'speedcore', 'happy hardcore', 'jersey club', 'gqom', 'amapiano', 'kuduro', 'baile funk', 'funk carioca', 'deep', 'minimal', 'acid', 'italo', 'hi-nrg', 'freestyle', 'ebm', 'industrial', 'dark disco', 'nu disco', 'electroclash', 'witch house', 'sky', 'tropical house', 'microhouse']),
    ('Jazz', 'jazz', '#3bff9d', ['jazz', 'swing', 'bebop', 'big band', 'bop', 'fusion', 'dixieland', 'ragtime', 'stride', 'cool jazz', 'free jazz', 'vocal jazz', 'lounge', 'exotica', 'easy listening']),
    ('Blues', 'blues', '#3b8bff', ['blues', 'delta blues', 'chicago blues', 'boogie-woogie', 'jug band']),
    ('Country', 'country', '#ffb347', ['country', 'bluegrass', 'americana', 'honky tonk', 'western', 'cowboy', 'outlaw', 'red dirt', 'texas', 'old-time', 'cajun', 'zydeco', 'appalachian', 'sertanejo', 'dansband']),
    ('Folk', 'folk', '#9be15d', ['folk', 'singer-songwriter', 'acoustic', 'celtic', 'cantautor', 'cantautori', 'traditional', 'trad', 'bard', 'sea shanty', 'shanty', 'fado', 'rebetiko', 'polka', 'volksmusik', 'joik', 'irish', 'scottish', 'chanson francaise', 'nueva cancion', 'trova', 'canto', 'bardcore', 'medieval', 'tuvan', 'throat singing']),
    ('Latina', 'latin', '#ff5f3b', ['latin', 'latin pop', 'latin rock', 'latin hip hop', 'latin alternative', 'latin indie', 'latin afrobeat', 'pop latino', 'rock en espanol', 'latin worship', 'latin christian', 'latino', 'reggaeton', 'cumbia', 'salsa', 'bachata', 'merengue', 'banda', 'corrido', 'corridos', 'norteno', 'mariachi', 'ranchera', 'tango', 'bossa nova', 'samba', 'pagode', 'forro', 'axe', 'vallenato', 'urbano', 'dembow', 'flamenco', 'tropical', 'son', 'cuarteto', 'chilena', 'mexicano', 'mexicana', 'espanol', 'argentino', 'colombiano', 'grupera', 'duranguense', 'tejano', 'bolero', 'nueva trova', 'champeta', 'perreo', 'guaracha', 'rumba', 'mambo', 'cha-cha-cha', 'boogaloo', 'brazilian', 'brasileiro', 'arrocha', 'piseiro', 'brega', 'frevo', 'chamame', 'folklore', 'musica', 'tropicalia', 'joropo', 'huayno', 'chicha', 'timba', 'bomba', 'plena', 'cubano', 'puerto rican', 'peruano', 'venezolano', 'trap latino', 'sierreno', 'tumbado']),
    ('Reggae y Caribe', 'reggae', '#7dff3b', ['reggae', 'dancehall', 'dub', 'ska', 'soca', 'calypso', 'zouk', 'kompa', 'rocksteady', 'lovers rock', 'roots', 'mento', 'bouyon', 'steelpan', 'chutney', 'gwoka', 'konpa', 'kompa', 'ragga']),
    ('Africana', 'afropop', '#ffe066', ['afropop', 'afrobeat', 'afro', 'highlife', 'soukous', 'mbalax', 'juju', 'fuji', 'bongo flava', 'kwaito', 'gengetone', 'naija', 'nigerian', 'ghanaian', 'kenyan', 'south african', 'congolese', 'zim', 'malian', 'african', 'azonto', 'makossa', 'benga', 'taarab', 'coupe-decale', 'zouglou', 'mbaqanga', 'isicathamiya', 'maskandi', 'ethiopian', 'gnawa', 'rai', 'chaabi']),
    ('Asia y Medio Oriente', 'desi pop', '#ffa3ff', ['desi', 'filmi', 'bollywood', 'bhangra', 'carnatic', 'hindustani', 'ghazal', 'qawwali', 'sufi', 'indian', 'tamil', 'telugu', 'kannada', 'malayalam', 'punjabi', 'bengali', 'marathi', 'gujarati', 'arabic', 'arab', 'khaleeji', 'dabke', 'turkish', 'persian', 'iranian', 'kurdish', 'armenian', 'israeli', 'mizrahi', 'gamelan', 'dangdut', 'thai', 'luk thung', 'mor lam', 'vietnamese', 'chinese', 'japanese', 'korean', 'mongolian', 'kpop', 'pakistani', 'nepali', 'sinhala', 'indonesian', 'malaysian', 'filipino', 'pinoy', 'cambodian', 'lao', 'tibetan', 'uyghur', 'kazakh', 'uzbek', 'azeri', 'georgian', 'mahraganat', 'shaabi', 'khaliji', 'gagaku', 'koto', 'guzheng', 'erhu', 'sitar', 'tabla', 'raga']),
    ('Clásica', 'classical', '#e6e6ff', ['classical', 'orchestra', 'orchestral', 'baroque', 'opera', 'choral', 'choir', 'chamber', 'symphony', 'symphonic', 'string quartet', 'quartet', 'quintet', 'trio', 'ensemble', 'piano', 'romantic era', 'early music', 'renaissance', 'minimalism', 'contemporary classical', 'cello', 'violin', 'viola', 'organ', 'harpsichord', 'lute', 'guitar', 'harp', 'flute', 'clarinet', 'oboe', 'bassoon', 'horn', 'trumpet', 'trombone', 'tuba', 'saxophone', 'brass', 'woodwind', 'percussion', 'soprano', 'tenor', 'baritone', 'mezzo-soprano', 'countertenor', 'operetta', 'zarzuela', 'gregorian', 'chant', 'cantata', 'oratorio', 'impressionism', 'serialism', 'neoclassical', 'neoclassicism', 'modern composition', 'composition', 'compositional', 'accordion', 'mandolin', 'banjo', 'marimba', 'carillon', 'bagpipe', 'band', 'wind ensemble', 'marching band', 'military band', 'brass band']),
    ('Religiosa', 'gospel', '#fff3a3', ['gospel', 'worship', 'christian', 'ccm', 'hymn', 'hymns', 'praise', 'louvor', 'louvores', 'devotional', 'kirtan', 'bhajan', 'nasheed', 'spiritual', 'spirituals', 'church', 'catholic', 'adoracion', 'musica cristiana', 'liturgical', 'sacred', 'mantra']),
    ('Experimental y Ambient', 'ambient', '#8a9bff', ['experimental', 'ambient', 'noise', 'drone', 'avant-garde', 'new age', 'meditation', 'sound', 'field recording', 'dark ambient', 'healing', 'sleep', 'binaural', 'musique concrete', 'electroacoustic', 'microtonal', 'free improvisation', 'lowercase', 'harsh noise', 'power electronics', 'sound art', 'tape', 'plunderphonics', 'hauntology', 'background music', 'relaxative', 'calming', 'focus', 'rain', 'white noise', 'asmr', 'nature']),
    ('Escena y Pantalla', 'soundtrack', '#b0c4de', ['soundtrack', 'video game', 'videogame', 'movie', 'film', 'tv', 'score', 'scorecore', 'musical', 'show tunes', 'broadway', 'cabaret', 'comedy', 'children', "children's", 'kids', 'lullaby', 'nursery', 'cartoon', 'disney', 'theme', 'trailer', 'circus', 'vaudeville', 'karaoke', 'poetry', 'spoken word', 'audiobook', 'reading', 'storytelling', 'radio', 'jingle', 'novelty', 'parody', 'drama', 'otacore', 'vgm', '8-bit', 'speedrun']),
]


def _index():
    keys = {}
    for i, (_, hub, _, kws) in enumerate(FAMILIES):
        for k in [hub, *kws]:
            keys.setdefault(k, i)
    return keys


KEYS = _index()


def family_of(name):
    """Family index for a genre name, or None if no keyword matches."""
    w = name.split()
    for i in range(len(w)):  # word-suffixes, longest first ("desi pop" before "pop")
        f = KEYS.get(' '.join(w[i:]))
        if f is not None:
            return f
    for L in range(len(w), 0, -1):  # any contiguous words, longest first
        for i in range(len(w) - L + 1):
            f = KEYS.get(' '.join(w[i:i + L]))
            if f is not None:
                return f
    for part in w:  # hyphenated parts: "post-grunge" -> grunge
        for p in part.split('-'):
            f = KEYS.get(p)
            if f is not None:
                return f
    return None
