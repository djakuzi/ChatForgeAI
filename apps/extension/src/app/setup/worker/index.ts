// Preserve the production worker's synchronous composition order.
import './privacy-bootstrap';
import '../../domain/automation/smart/journal-rpc';
import '../../domain/sessions/runtime/lease-rpc';
import '../../domain/privacy/runtime/shutdown';
import '../../domain/sessions/runtime/manager';
