import type { FormControl } from "../components/FormControl";
import type { FormGroup } from "../components/FormGroup";
import type { FormArray } from "../components/FormArray";
import type { FormService } from "../FormService";

// A group's or form's value type is independent of its child's value type.
export type FormParent<T> = FormGroup<any> | FormService<any> | FormArray<T>;

export type FormControlType<T> = FormControl<T | null> | FormGroup<T & Record<string, any>> | FormArray<T>;

export type FormArrayItem<T> = 
    | { [key: string]: FormControlType<T> }
    | FormControlType<T>;

export type FormArrayItems<T> = Array<FormArrayItem<T>>;