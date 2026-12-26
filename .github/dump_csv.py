"""Writes tables of a pg_dump file as CSV for Excel, so that the nightly backup downloads the data only once.
Usage: python3 dump_csv.py database.sql <folder> table table ..."""
import csv
import re
import sys

LETTERS = {"b": "\b", "f": "\f", "n": "\n", "r": "\r", "t": "\t", "v": "\v"}


def value(x):
    if x == "\\N":
        return None
    return re.sub(r"\\(.)", lambda m: LETTERS.get(m[1], m[1]), x, flags=re.S) if "\\" in x else x


def main(dump, folder, wanted):
    found = {}
    with open(dump, encoding="utf-8", newline="\n") as f:
        for line in f:
            m = re.match(r"COPY public\.\"?(\w+)\"? \((.*)\) FROM stdin;\n$", line)
            if not m or m[1] not in wanted:
                continue
            with open("%s/%s.csv" % (folder, m[1]), "w", encoding="utf-8-sig", newline="") as out:   # -sig: Excel shows Tamil and Telugu correctly
                w = csv.writer(out, lineterminator="\n")
                w.writerow([c.strip().strip('"') for c in m[2].split(",")])
                n = 0
                for row in f:
                    if row == "\\.\n":
                        break
                    w.writerow([value(x) for x in row[:-1].split("\t")])
                    n += 1
            found[m[1]] = n
    return found


if __name__ == "__main__":
    got = main(sys.argv[1], sys.argv[2], set(sys.argv[3:]))
    missing = [t for t in sys.argv[3:] if t not in got]
    if missing:
        sys.exit("not in the dump: " + ", ".join(missing))
