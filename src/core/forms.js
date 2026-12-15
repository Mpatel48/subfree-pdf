// Reading and filling PDF form fields (AcroForms). Pure pdf-lib.
import { PDFTextField, PDFCheckBox, PDFDropdown, PDFRadioGroup, PDFOptionList } from "pdf-lib";
import { loadPdf } from "./pages.js";

/**
 * Lists the fillable fields of a PDF in document order.
 * @param {Uint8Array} bytes
 * @returns {Promise<{name: string, type: "text"|"checkbox"|"dropdown"|"radio"|"list", value: string|boolean, options: string[], multiline: boolean}[]>}
 */
export async function readFields(bytes) {
  const doc = await loadPdf(bytes);
  return doc.getForm().getFields().flatMap((f) => {
    const name = f.getName();
    if (f instanceof PDFTextField) return [{ name, type: "text", value: f.getText() ?? "", options: [], multiline: f.isMultiline() }];
    if (f instanceof PDFCheckBox) return [{ name, type: "checkbox", value: f.isChecked(), options: [], multiline: false }];
    if (f instanceof PDFDropdown) return [{ name, type: "dropdown", value: f.getSelected()[0] ?? "", options: f.getOptions(), multiline: false }];
    if (f instanceof PDFOptionList) return [{ name, type: "list", value: f.getSelected()[0] ?? "", options: f.getOptions(), multiline: false }];
    if (f instanceof PDFRadioGroup) return [{ name, type: "radio", value: f.getSelected() ?? "", options: f.getOptions(), multiline: false }];
    return []; // buttons and signature fields can't be filled with a value
  });
}

/**
 * Writes values into form fields. Fields not named in `values` are left as they are.
 * @param {Uint8Array} bytes
 * @param {Record<string, string|boolean>} values
 * @param {{flatten?: boolean}} [opts]  flatten: bake the answers into the page so they can't be edited any more
 * @returns {Promise<Uint8Array>}
 */
export async function fillFields(bytes, values, { flatten = false } = {}) {
  const doc = await loadPdf(bytes);
  const form = doc.getForm();
  for (const [name, value] of Object.entries(values)) {
    const f = form.getField(name);
    if (f instanceof PDFTextField) f.setText(String(value));
    else if (f instanceof PDFCheckBox) (value ? f.check() : f.uncheck());
    else if (f instanceof PDFDropdown || f instanceof PDFOptionList) (value ? f.select(String(value)) : f.clear());
    else if (f instanceof PDFRadioGroup) (value ? f.select(String(value)) : f.clear());
  }
  if (flatten) form.flatten();
  return doc.save();
}
