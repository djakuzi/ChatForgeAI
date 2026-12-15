import { mountAuxiliaryFixture } from './auxiliary-fixture';
import { mountEditorFixture } from './editor-fixture';
import { mountFixture } from './fixture';
import { mountVanillaView } from './vanilla-view';

mountFixture(mountVanillaView);
mountEditorFixture();
mountAuxiliaryFixture();
