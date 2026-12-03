import io
import wave

from backend.app import catalog as c
from backend.app import engine as eng
from backend.app import voice


def test_every_recorded_line_is_a_text_the_app_says():
    said = {t[0].strip() for t in eng.T.values()} | {a for a, _ in eng.ACKS} | {s[2] for s in c.BASE_SLOTS + c.END_SLOTS}
    for p in c.PRODUCTS:
        said |= {s[2] for s in c.slots_for({"top_products": {"items": [p]}})}
    assert set(voice.CLIPS) <= said
    assert all((voice.HERE / f).exists() for f in voice.CLIPS.values())


def test_acknowledgement_and_question_are_joined():
    data = voice.render("আচ্ছা। আপনার দোকানটি কী ধরনের?")
    with wave.open(io.BytesIO(data)) as w:
        assert 1.5 < w.getnframes() / w.getframerate() < 4
    assert voice.render("আচ্ছা। অচেনা প্রশ্ন?") is None
    assert voice.render("What type of shop do you have?") is None
