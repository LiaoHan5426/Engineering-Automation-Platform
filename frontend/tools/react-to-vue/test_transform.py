"""Fixture tests for the lightweight React-to-Vue TSX helper."""
import importlib.util
from pathlib import Path
import unittest

MODULE = Path(__file__).with_name("transform.py")
spec = importlib.util.spec_from_file_location("dsh_react_to_vue", MODULE)
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)


class ReactToVueTests(unittest.TestCase):
    def test_rewrites_dom_attributes_and_flags_hooks(self):
        src = '<label htmlFor="x" className="row" />\nuseEffect(() => {}, [])'
        out, notes = mod.transform_tsx(src)
        self.assertEqual(out, '<label for="x" class="row" />\nuseEffect(() => {}, [])')
        self.assertEqual(notes, ["Manual Vue adaptation required for useEffect"])


if __name__ == "__main__":
    unittest.main()
