# Turns `bw list items` into bwp's picker rows, one per login, as TSV:
#   id, display line, name, preview (lines joined by \u001f)
# Rows hold no secrets; bwp fetches each one on demand with `bw get`.

def color($code): "\u001b[\($code)m" + . + "\u001b[0m";

# Pads or truncates to exactly $n characters so the columns line up.
def fit($n):
  if length > $n then .[:$n - 1] + "…"
  elif length == $n then .
  else . + (" " * ($n - length))
  end;

def host: (capture("^[a-zA-Z][a-zA-Z0-9+.-]*://(?<h>[^/:?#]+)") | .h) // .;

# Column width: the longest value, between $lo and $hi. (Parameters named
# $min or $max would shadow jq's min and max.)
def width($lo; $hi): map(length) + [$lo] | max | [., $hi] | min;

[ .[]
  | select(.type == 1)
  | {
      id,
      name,
      user: (.login.username // ""),
      uris: [.login.uris[]?.uri | select(. != null)],
      totp: (.login.totp != null),
      fav: (.favorite == true),
      updated: ((.revisionDate // "")[:10])
    }
]
| sort_by(.name | ascii_downcase)
| (map(.name) | width(4; 32)) as $nameW
| (map(.user) | width(8; 32)) as $userW
| .[]
| [
    .id,
    ( (if .fav then "★ " | color("33") else "  " end)
      + (.name | fit($nameW)) + "  "
      + (.user | fit($userW) | color("2")) + "  "
      + (if .totp then "2FA" | color("35") else "   " end) + "  "
      + (if .uris == [] then "" else .uris[0] | host | color("36") end)
    ),
    .name,
    ( [ (.name | color("1")),
        "",
        "Username  " + (if .user == "" then "none" | color("2") else .user end),
        "2FA code  " + (if .totp then "yes" else "no" | color("2") end)
      ]
      + (if .updated == "" then [] else ["Updated   " + .updated] end)
      + (if .uris == [] then [] else ["", "URLs"] + (.uris | map("  " + . | color("36"))) end)
      | join("\u001f")
    )
  ]
| @tsv
