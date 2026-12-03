"""
change_setting.py

Turns portal switches on and off without changing any code. Run it from the
server folder:

    python change_setting.py                      (show every setting)
    python change_setting.py ferry_running true   (ferry is running again)
    python change_setting.py uod_live false       (stop showing the saved UOD)
    python change_setting.py uod_default "LSAF"   (what to show instead)

It uses the database in server/.env (DB_NAME), which is the same one the
live site reads, so the change shows up on the portal right away.
"""

import sys

from storage import load_all_settings, save_setting

# The settings the portal uses, and what each one does.
KNOWN_SETTINGS = {
    "ferry_running": "true or false. false covers the ferry hours with 'Not running until spring'.",
    "uod_live": "true or false. false shows uod_default instead of the saved Uniform of the Day.",
    "uod_default": "The uniform shown while uod_live is false, e.g. LSAF.",
}

# Settings that must be "true" or "false".
TRUE_FALSE_SETTINGS = ["ferry_running", "uod_live"]

# The longest value the database accepts (see setup_database.py).
MAX_VALUE_LENGTH = 200


def show_settings():
    """Print every saved setting, then the list of settings that can be changed."""
    saved = load_all_settings()
    if len(saved) == 0:
        print("No settings are saved yet (the portal uses its defaults).")
    else:
        print("Current settings:")
        for setting in saved:
            print("  " + setting["name"] + " = " + setting["value"])

    print()
    print("Settings you can change:")
    for name, meaning in KNOWN_SETTINGS.items():
        print("  " + name + ": " + meaning)


def main():
    """Read a setting name and value from the command line and save them."""
    # sys.argv is the list of words typed after "python":
    #   sys.argv[0] = "change_setting.py", sys.argv[1] = name, sys.argv[2] = value
    if len(sys.argv) < 3:
        show_settings()
        print()
        print("To change one:  python change_setting.py ferry_running true")
        return

    name = sys.argv[1].strip()
    value = sys.argv[2].strip()

    if name not in KNOWN_SETTINGS:
        print('"' + name + '" is not a setting. Run with no words after it to see the list.')
        sys.exit(1)
    if name in TRUE_FALSE_SETTINGS:
        value = value.lower()
        if value != "true" and value != "false":
            print(name + " must be true or false.")
            sys.exit(1)
    if value == "" or len(value) > MAX_VALUE_LENGTH:
        print("The value must be 1 to " + str(MAX_VALUE_LENGTH) + " characters.")
        sys.exit(1)

    save_setting(name, value)
    print("Saved! " + name + " = " + value)


# Only run when this file is run directly (python change_setting.py ...).
if __name__ == "__main__":
    main()
