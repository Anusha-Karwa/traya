# Speaker / overlap review

For one consultation recording and its transcript, this finds who speaks each line (Coach, Customer, a second
staff voice or a third person), where two people talk at once, where a line holds two speakers and needs splitting,
garbled lines and speech the transcript missed. Each fix gets a confidence score. Everything runs locally on CPU.

## Run

```bash
pip install --index-url https://download.pytorch.org/whl/cpu torch torchaudio && pip install -r requirements.txt
```

```bash
python pipeline.py data/<call> --audio <recording.m4a> --transcript <transcript.json>
```

The first run copies the inputs into `data/<call>/` and writes `data/<call>/<name>_speaker_review.xlsx`.
A 48-minute call takes about 40 minutes on 4 CPUs (most of it speech separation). Stages are cached, so a re-run
after editing `review.json` takes seconds.

Transcripts: LeadVision `.json`, `.srt`, `.vtt` or `.csv` with start/end/text (and speaker, if any).

## review.json (the human / Claude review of the text)

Keyword cues give a first guess at each line's speaker. Read `data/<call>/lines.txt` and correct it here:

```json
{
  "labels":  {"12": ["Customer", "describes own hair"], "88": ["Other staff", "talks about customer in 3rd person"]},
  "mixed":   {"40": "Coach asks stress level -> Customer answers 'high'"},
  "garbled": [4, 7, 8],
  "keep_check": [79]
}
```

Labels: Coach, Customer, Other staff, Other, Unclear. `keep_check` stops the voice from overriding the text on those lines.

## Not in this repository

`data/` is git-ignored: recordings, transcripts and reports contain customers' health details.
