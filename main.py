from pathlib import Path


EXCUSE = (
    "I only flipped inside out in this downpour to test that 'rainproof' blowout "
    "while your stylist's still counting your $90."
)


if __name__ == "__main__":
    Path("/output/entry.txt").write_text(EXCUSE, encoding="utf-8")
