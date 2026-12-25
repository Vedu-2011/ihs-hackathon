# Last edits: the cafe is open and the video is up

For after [IF-ALERTS-OFF.md](IF-ALERTS-OFF.md) path B or [ALERTS-ON-STEPS.md](ALERTS-ON-STEPS.md) was run. The same edits fit both. Nothing on this page has been done yet.

1. On the live site, open a line named "Sunny Corner Cafe". Check that `/r/sunny-corner-cafe/join` loads.
2. Upload the video that fits (the table in [DEVPOST.md](DEVPOST.md)), open its link while signed out, and put it in the video slot of the write-up.
3. Run this. It makes every change below, or none if any old text doesn't match. `$LL` is my own folder for the pictures, video and helper scripts. It is not in this repo.

   ```
   node $LL/last-edits/apply.mjs <repo folder> --date "Dec 25, 2026" --video "https://youtu.be/..."
   ```

   The date is an example. To only see if everything fits, use `--check` in place of `--date` and `--video`.
4. Read `git diff`, commit, push. Then make the Lineage report, because it reads the commits. Its link goes only on Devpost.

## Exact text

`{{DATE}}` and `{{VIDEO}}` are filled in by the command. An empty "New" means delete the old text.

### Rubric check: `submission/RUBRIC.md`

**1.** Presentation gaps, the cafe.

Old:

```text
One thing in them can't be tried on the live site yet: the Sunny Corner Cafe link. The video is cut
```

New:

```text
The video is made
```

**2.** Presentation gaps, the video.

Old:

```text
but not uploaded, and it is required.
```

New:

```text
and uploaded: {{VIDEO}}. A few shots are older than the final version, and [VIDEO.md](VIDEO.md) lists them.
```

**3.** "Before submitting" 2.

Old:

```text
2. Open "Sunny Corner Cafe" on the live site, so the link in the video works. On Dec 23 it said "Restaurant not found".
```

New:

```text
2. Done {{DATE}}: "Sunny Corner Cafe" is open on the live site, so the link in the video works.
```

**4.** "Before submitting" 3.

Old:

```text
3. Listen to the voice video, then upload it.
```

New:

```text
3. Done {{DATE}}: the video is uploaded.
```

**5.** The table.

Old:

```text
with my own voice. Not uploaded. [VIDEO.md](VIDEO.md) |
```

New:

```text
with my own voice. Uploaded: {{VIDEO}} |
```

### Claims: `submission/CLAIMS.md`

**6.** The cafe's link.

Old:

```text
`/r/sunny-corner-cafe/join`, the link in the video, said "Restaurant not found" on Dec 23, 11:33 AM PT: nobody had opened that cafe there yet.
```

New:

```text
`/r/sunny-corner-cafe/join`, the link in the video, works since {{DATE}}.
```

### Release notes: `docs/RELEASE.md`

**7.** "Still open" 2.

Old:

```text
2. **"Sunny Corner Cafe" is not open on the live site.** Its link is in the video and still says "Restaurant not found".
```

New:

```text
2. Done {{DATE}}: "Sunny Corner Cafe" is open on the live site.
```

**8.** The last line.

Old:

```text
Not done as of Dec 23, 6:05 AM PT.
```

New:

```text
Done {{DATE}}.
```

### Video: `submission/VIDEO.md`

**9.** Top of the page.

Old:

```text
**Not uploaded yet.**
```

New:

```text
**Uploaded:** {{VIDEO}}
```

**10.** "Before uploading" 2.

Old:

```text
2. **Still to do:** open a line named "Sunny Corner Cafe" on the live site. The video says "Same link today", but on Dec 23 at 6:05 AM PT
   that link still said "Restaurant not found", because nobody has opened that cafe there yet.
```

New:

```text
2. Done {{DATE}}: a line named "Sunny Corner Cafe" is open on the live site, so "Same link today" in the video is true.
```
