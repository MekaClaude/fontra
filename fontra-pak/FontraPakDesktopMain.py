"""The start of Fontra Pak Desktop: the same application as FontraPakMain.py.

The server is a child process that starts here, too. It continues inside
freeze_support(), so it never loads Qt, and uses less memory.
"""

import multiprocessing

if __name__ == "__main__":
    multiprocessing.freeze_support()

    from FontraPakMain import main

    main()
