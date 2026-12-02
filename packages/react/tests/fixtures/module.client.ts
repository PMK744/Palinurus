// A client module, imported directly by the test thanks to defineClientScript.
import { defineClientScript } from "../../src";

import { label } from "./label";

export default defineClientScript<{ count: number }>(
  import.meta,
  (element, context) => {
    element.textContent = label(context.props.count);
    return {
      update: (props) => (element.textContent = label(props.count))
    };
  }
);
