
const express = require('express');
const axios = require('axios');
const dotenv = require('dotenv');

dotenv.config();

const app = express();
const port = process.env.PORT || 3000;

app.use(express.json());

app.get('/', (req, res) => {
  res.send('Z-API MCP Server is running!');
});

// Helper function to make Z-API requests with enhanced error handling
async function makeZapiRequest(method, endpoint, payload = null) {
  const instanceId = process.env.ZAPI_INSTANCE_ID;
  const apiToken = process.env.ZAPI_API_TOKEN;
  const securityToken = process.env.ZAPI_SECURITY_TOKEN;
  const baseUrl = process.env.ZAPI_BASE_URL || 'https://api.z-api.io';

  if (!instanceId || !apiToken || !securityToken) {
    const authError = new Error('Z-API credentials are not configured in environment variables.');
    authError.statusCode = 500; // Internal Server Error
    throw authError;
  }

  const url = `${baseUrl}/instances/${instanceId}/token/${apiToken}${endpoint}`;

  const headers = {
    'Client-Security-Token': securityToken,
    'Content-Type': 'application/json'
  };

  console.log(`[INFO] Making Z-API request: ${method} ${url}`);
  if (payload) {
      console.log('[INFO] Request Payload:', JSON.stringify(payload, null, 2));
  }


  try {
    const response = await axios({
      method: method,
      url: url,
      headers: headers,
      data: payload, // Use 'data' for POST/PUT requests with axios
      timeout: 20000 // Increased timeout to 20 seconds
    });

    console.log('[INFO] Z-API Response Status:', response.status);
    console.log('[INFO] Z-API Response Data:', JSON.stringify(response.data, null, 2));

    return response.data;

  } catch (error) {
    console.error('[ERROR] Error during Z-API request:', error.message);
    if (error.response) {
      console.error('[ERROR] Z-API Error Response Status:', error.response.status);
      console.error('[ERROR] Z-API Error Response Data:', JSON.stringify(error.response.data, null, 2));
      const zapiError = new Error('Z-API API Error');
      zapiError.statusCode = error.response.status;
      zapiError.responseBody = error.response.data; // Include Z-API response body
      throw zapiError;
    } else if (error.request) {
      console.error('[ERROR] No response received from Z-API.');
      const requestError = new Error('Z-API Request Error: No response received.');
      requestError.statusCode = 504; // Gateway Timeout
      throw requestError;
    } else {
      console.error('[ERROR] Error setting up Z-API request.');
      const setupError = new Error(`Z-API Request Setup Error: ${error.message}`);
      setupError.statusCode = 500; // Internal Server Error
      throw setupError;
    }
  }
}


// --- MCP Endpoints ---

// /mcp/search_nodes
app.post('/mcp/search_nodes', async (req, res) => {
  console.log('[INFO] Endpoint called: /mcp/search_nodes');
  console.log('[INFO] Request Body:', JSON.stringify(req.body, null, 2));
  try {
    // Validate input
    const { query, limit } = req.body;
    if (query !== undefined && typeof query !== 'string') {
        return res.status(400).json({ success: false, error: { message: 'Invalid input: query must be a string if provided.' } } ); // Added return
    }
     if (limit !== undefined && typeof limit !== 'number') {
        return res.status(400).json({ success: false, error: { message: 'Invalid input: limit must be a number if provided.' } } ); // Added return
    }

    // Z-API does not have a concept of 'nodes' like n8n.
    // We return a hardcoded list of available Z-API functionalities as 'nodes'.
    const availableNodes = [
      { id: 'zapi-send-text', type: 'zapi-send-text', purpose: 'Send a text message via Z-API', displayName: 'Z-API Send Text', description: 'Sends a plain text message to a phone number.' },
      { id: 'zapi-send-image', type: 'zapi-send-image', purpose: 'Send an image via Z-API', displayName: 'Z-API Send Image', description: 'Sends an image from a public URL with an optional caption.' },
      { id: 'zapi-get-status', type: 'zapi-get-status', purpose: 'Check Z-API instance status', displayName: 'Z-API Get Status', description: 'Checks if the Z-API instance is connected and ready.' },
      // Add other relevant Z-API functionalities here if needed, based on Postman collection
    ];

    const searchQuery = query ? query.toLowerCase() : '';
    const resultLimit = limit || availableNodes.length;

    const filteredNodes = availableNodes.filter(node =>
      node.displayName.toLowerCase().includes(searchQuery) ||
      node.description.toLowerCase().includes(searchQuery) ||
      node.type.toLowerCase().includes(searchQuery)
    ).slice(0, resultLimit);

    console.log('[INFO] Search nodes processed successfully.');
    res.json({ success: true, data: { nodes: filteredNodes } });
  } catch (error) {
    console.error('[ERROR] Error processing /mcp/search_nodes:', error);
    res.status(500).json({ success: false, error: { message: error.message || 'An internal server error occurred.' } });
  }
});

// /mcp/get_node_info
app.post('/mcp/get_node_info', async (req, res) => {
  console.log('[INFO] Endpoint called: /mcp/get_node_info');
  console.log('[INFO] Request Body:', JSON.stringify(req.body, null, 2));
  try {
    // Validate input
    const { nodeType } = req.body;
     if (typeof nodeType !== 'string' || !nodeType) {
        return res.status(400).json({ success: false, error: { message: 'Invalid input: nodeType is required and must be a string.' } }); // Added return
    }

    // Return basic info for a specific 'node' type based on Z-API capability
    // This should match the 'type' from search_nodes
    const nodeInfo = {
      'zapi-send-text': { displayName: 'Z-API Send Text', description: 'Sends a plain text message.', parameters: ['phone', 'message'] },
      'zapi-send-image': { displayName: 'Z-API Send Image', description: 'Sends an image from a public URL.', parameters: ['phone', 'image', 'caption'] },
      'zapi-get-status': { displayName: 'Z-API Get Status', description: 'Checks instance status.', parameters: [] },
      // Add info for other node types based on Postman collection
    };

    if (nodeInfo[nodeType]) {
      console.log('[INFO] Get node info processed successfully.');
      res.json({ success: true, data: { node: { type: nodeType, ...nodeInfo[nodeType] } } });
    } else {
      console.warn(`[WARN] Node type not found for info: ${nodeType}`);
      res.status(404).json({ success: false, error: { message: 'Node type not found' } });
    }
  } catch (error) {
    console.error('[ERROR] Error processing /mcp/get_node_info:', error);
    res.status(500).json({ success: false, error: { message: error.message || 'An internal server error occurred.' } });
  }
});

// /mcp/validate_params
app.post('/mcp/validate_params', async (req, res) => {
  console.log('[INFO] Endpoint called: /mcp/validate_params');
  console.log('[INFO] Request Body:', JSON.stringify(req.body, null, 2));
  try {
    // Validate input
    const { nodeType, params } = req.body;
    if (typeof nodeType !== 'string' || !nodeType) {
        return res.status(400).json({ success: false, error: { message: 'Invalid input: nodeType is required and must be a string.' } }); // Added return
    }
     if (params === undefined || typeof params !== 'object' || params === null) {
        return res.status(400).json({ success: false, error: { message: 'Invalid input: params is required and must be an object.' } }); // Added return
    }

    let errors = [];

    // Basic validation based on known Z-API parameters
    if (nodeType === 'zapi-send-text') {
      if (!params.phone || typeof params.phone !== 'string') errors.push({ field: 'phone', message: 'Phone number is required and must be a string', severity: 'error' });
      if (!params.message || typeof params.message !== 'string') errors.push({ field: 'message', message: 'Message text is required and must be a string', severity: 'error' });
      // Basic phone format check (very simplified)
      if (params.phone && typeof params.phone === 'string' && params.phone.length < 10) {
          errors.push({ field: 'phone', message: 'Phone number seems too short', severity: 'warning' });
      }
    } else if (nodeType === 'zapi-send-image') {
      if (!params.phone || typeof params.phone !== 'string') errors.push({ field: 'phone', message: 'Phone number is required and must be a string', severity: 'error' });
      if (!params.image || typeof params.image !== 'string') errors.push({ field: 'image', message: 'Image URL is required and must be a string', severity: 'error' });
       if (params.phone && typeof params.phone === 'string' && params.phone.length < 10) {
          errors.push({ field: 'phone', message: 'Phone number seems too short', severity: 'warning' });
      }
       if (params.image && typeof params.image === 'string' && !params.image.startsWith('http')) {
          errors.push({ field: 'image', message: 'Image must be a valid public URL (http/https)', severity: 'error' });
      }
       if (params.caption !== undefined && typeof params.caption !== 'string') {
           errors.push({ field: 'caption', message: 'Caption must be a string if provided', severity: 'error' });
       }
    } else if (nodeType === 'zapi-get-status') {
        // No parameters to validate, but check if any were unexpectedly sent
         if (Object.keys(params).length > 0) {
             errors.push({ message: 'No parameters expected for zapi-get-status', severity: 'warning' });
         }
    } else {
       errors.push({ message: 'Unknown node type for validation', severity: 'error' });
    }


    if (errors.length > 0) {
      console.log('[INFO] Parameter validation found errors/warnings.');
      res.json({ success: true, data: { valid: false, errors: errors } });
    } else {
       console.log('[INFO] Parameter validation successful.');
      res.json({ success: true, data: { valid: true } });
    }
  } catch (error) {
    console.error('[ERROR] Error processing /mcp/validate_params:', error);
     res.status(500).json({ success: false, error: { message: error.message || 'An internal server error occurred.' } });
  }
});

// /mcp/validate_workflow - Placeholder
app.post('/mcp/validate_workflow', async (req, res) => {
  console.log('[INFO] Endpoint called: /mcp/validate_workflow');
  console.log('[INFO] Request Body:', JSON.stringify(req.body, null, 2));
  try {
    // Z-API itself does not have 'workflows' to validate. This is a placeholder for MCP compatibility.
    // Validate workflow structure if needed for MCP, but Z-API integration doesn't use this for its own validation.
    const { workflow } = req.body;
     if (workflow === undefined || typeof workflow !== 'object' || workflow === null) {
        console.warn('[WARN] Workflow object missing or invalid in /mcp/validate_workflow.');
        // Still return success:true but with invalid status as per MCP spec if input is bad?
        // Or return 400? Leaning towards 400 for invalid input.
         return res.status(400).json({ success: false, error: { message: 'Invalid input: workflow object is required.' } }); // Added return
    }

    console.warn('MCP endpoint /mcp/validate_workflow called, but Z-API does not support workflow validation.');
    res.json({ success: true, data: { valid: true, message: 'Workflow validation is not applicable for Z-API endpoints themselves.' } });
  } catch (error) {
    console.error('[ERROR] Error processing /mcp/validate_workflow:', error);
     res.status(500).json({ success: false, error: { message: error.message || 'An internal server error occurred.' } });
  }
});

// /mcp/generate_workflow - Placeholder
app.post('/mcp/generate_workflow', async (req, res) => {
  console.log('[INFO] Endpoint called: /mcp/generate_workflow');
  console.log('[INFO] Request Body:', JSON.stringify(req.body, null, 2));
  try {
    // Z-API does not generate workflows. This is a placeholder for MCP compatibility.
     const { nodes, connections } = req.body;
     if (nodes === undefined || !Array.isArray(nodes) || connections === undefined || typeof connections !== 'object') {
         console.warn('[WARN] Invalid input for /mcp/generate_workflow.');
          return res.status(400).json({ success: false, error: { message: 'Invalid input: nodes (array) and connections (object) are required.' } }); // Added return
     }

    console.warn('MCP endpoint /mcp/generate_workflow called, but Z-API does not support workflow generation.');
     res.json({ success: true, data: { workflow: { nodes: nodes, connections: connections, settings: {}}, message: 'Workflow generation is not applicable for Z-API endpoints themselves.' } });
  } catch (error) {
    console.error('[ERROR] Error processing /mcp/generate_workflow:', error);
     res.status(500).json({ success: false, error: { message: error.message || 'An internal server error occurred.' } });
  }
});

// /mcp/optimize_workflow - Placeholder
app.post('/mcp/optimize_workflow', async (req, res) => {
  console.log('[INFO] Endpoint called: /mcp/optimize_workflow');
  console.log('[INFO] Request Body:', JSON.stringify(req.body, null, 2));
  try {
    // Z-API does not optimize workflows. This is a placeholder for MCP compatibility.
    const { workflow } = req.body;
     if (workflow === undefined || typeof workflow !== 'object' || workflow === null) {
        console.warn('[WARN] Invalid input for /mcp/optimize_workflow.');
         return res.status(400).json({ success: false, error: { message: 'Invalid input: workflow object is required.' } }); // Added return
    }
    console.warn('MCP endpoint /mcp/optimize_workflow called, but Z-API does not support workflow optimization.');
    res.json({ success: true, data: { workflow: req.body.workflow , message: 'Workflow optimization is not applicable for Z-API endpoints themselves. Returning input workflow.' } });
  } catch (error) {
    console.error('[ERROR] Error processing /mcp/optimize_workflow:', error);
     res.status(500).json({ success: false, error: { message: error.message || 'An internal server error occurred.' } });
  }
});

// /mcp/check_connections - Placeholder
app.post('/mcp/check_connections', async (req, res) => {
  console.log('[INFO] Endpoint called: /mcp/check_connections');
  console.log('[INFO] Request Body:', JSON.stringify(req.body, null, 2));
   try {
     const { connections } = req.body;
      if (connections === undefined || typeof connections !== 'object' || connections === null) {
         console.warn('[WARN] Invalid input for /mcp/check_connections.');
          return res.status(400).json({ success: false, error: { message: 'Invalid input: connections object is required.' } }); // Added return
      }
    // Z-API does not have workflow connections. This is a placeholder for MCP compatibility.
    console.warn('MCP endpoint /mcp/check_connections called, but Z-API does not support workflow connections.');
    res.json({ success: true, data: { valid: true, invalidConnections: [], message: 'Connection checking is not applicable for Z-API endpoints themselves.' } });
   } catch (error) {
    console.error('[ERROR] Error processing /mcp/check_connections:', error);
     res.status(500).json({ success: false, error: { message: error.message || 'An internal server error occurred.' } });
   }
});

// /mcp/get_input_schema
app.post('/mcp/get_input_schema', async (req, res) => {
  console.log('[INFO] Endpoint called: /mcp/get_input_schema');
  console.log('[INFO] Request Body:', JSON.stringify(req.body, null, 2));
  try {
    // Validate input
    const { nodeType } = req.body;
    if (typeof nodeType !== 'string' || !nodeType) {
        return res.status(400).json({ success: false, error: { message: 'Invalid input: nodeType is required and must be a string.' } }); // Added return
    }

    // Return expected input schema for a 'node' type based on Z-API payload
    const inputSchemas = {
      'zapi-send-text': { type: 'object', properties: { phone: { type: 'string' }, message: { type: 'string' } }, required: ['phone', 'message'], description: 'Input data for sending a text message.' },
      'zapi-send-image': { type: 'object', properties: { phone: { type: 'string' }, image: { type: 'string' }, caption: { type: 'string' } }, required: ['phone', 'image'], description: 'Input data for sending an image.' },
      'zapi-get-status': { type: 'object', properties: {}, description: 'No specific input required for checking status.' }, // No specific input required
       // Add schemas for other node types if needed based on Postman collection
    };

     if (inputSchemas[nodeType]) {
       console.log('[INFO] Get input schema processed successfully.');
      res.json({ success: true, data: { schema: inputSchemas[nodeType] } });
    } else {
      console.warn(`[WARN] Node type not found for input schema: ${nodeType}`);
      res.status(404).json({ success: false, error: { message: 'Node type not found' } });
    }
  } catch (error) {
    console.error('[ERROR] Error processing /mcp/get_input_schema:', error);
     res.status(500).json({ success: false, error: { message: error.message || 'An internal server error occurred.' } });
  }
});

// /mcp/get_output_schema
app.post('/mcp/get_output_schema', async (req, res) => {
  console.log('[INFO] Endpoint called: /mcp/get_output_schema');
  console.log('[INFO] Request Body:', JSON.stringify(req.body, null, 2));
  try {
    // Validate input
    const { nodeType } = req.body;
    if (typeof nodeType !== 'string' || !nodeType) {
        return res.status(400).json({ success: false, error: { message: 'Invalid input: nodeType is required and must be a string.' } }); // Added return
    }

    // Return expected output schema for a 'node' type based on Z-API response
    const outputSchemas = {
      'zapi-send-text': { type: 'object', properties: { messageId: { type: 'string', description: 'The ID of the sent message.' } }, required: ['messageId'], description: 'Response data after sending a text message.' },
      'zapi-send-image': { type: 'object', properties: { messageId: { type: 'string', description: 'The ID of the sent message.' } }, required: ['messageId'], description: 'Response data after sending an image.' },
      'zapi-get-status': { type: 'object', properties: { connected: { type: 'boolean', description: 'Is the instance connected to WhatsApp?' }, authenticated: { type: 'boolean', description: 'Is the instance authenticated?' }, isOnline: { type: 'boolean', description: 'Is the instance online?' } }, required: ['connected', 'authenticated', 'isOnline'], description: 'Response data for instance status.' },
      // Add schemas for other node types if needed based on Postman collection
    };

     if (outputSchemas[nodeType]) {
       console.log('[INFO] Get output schema processed successfully.');
      res.json({ success: true, data: { schema: outputSchemas[nodeType] } });
    } else {
      console.warn(`[WARN] Node type not found for output schema: ${nodeType}`);
      res.status(404).json({ success: false, error: { message: 'Node type not found' } });
    }
  } catch (error) {
    console.error('[ERROR] Error processing /mcp/get_output_schema:', error);
     res.status(500).json({ success: false, error: { message: error.message || 'An internal server error occurred.' } });
  }
});

// /mcp/get_node_essentials
app.post('/mcp/get_node_essentials', async (req, res) => {
  console.log('[INFO] Endpoint called: /mcp/get_node_essentials');
  console.log('[INFO] Request Body:', JSON.stringify(req.body, null, 2));
  try {
    // Validate input
    const { nodeType } = req.body;
    if (typeof nodeType !== 'string' || !nodeType) {
        return res.status(400).json({ success: false, error: { message: 'Invalid input: nodeType is required and must be a string.' } }); // Added return
    }

    // Return essential parameters for a 'node' type based on Z-API requirements
    const essentials = {
      'zapi-send-text': { required: ['phone', 'message'], optional: [] },
      'zapi-send-image': { required: ['phone', 'image'], optional: ['caption'] },
      'zapi-get-status': { required: [], optional: [] },
       // Add essentials for other node types if needed based on Postman collection
    };

    if (essentials[nodeType]) {
      console.log('[INFO] Get node essentials processed successfully.');
      res.json({ success: true, data: { essentials: essentials[nodeType] } });
    } else {
      console.warn(`[WARN] Node type not found for essentials: ${nodeType}`);
      res.status(404).json({ success: false, error: { message: 'Node type not found' } });
    }
  } catch (error) {
    console.error('[ERROR] Error processing /mcp/get_node_essentials:', error);
     res.status(500).json({ success: false, error: { message: error.message || 'An internal server error occurred.' } });
  }
});

// /mcp/get_node_schema
app.post('/mcp/get_node_schema', async (req, res) => {
  console.log('[INFO] Endpoint called: /mcp/get_node_schema');
  console.log('[INFO] Request Body:', JSON.stringify(req.body, null, 2));
  try {
    // Validate input
    const { nodeType } = req.body;
    if (typeof nodeType !== 'string' || !nodeType) {
        return res.status(400).json({ success: false, error: { message: 'Invalid input: nodeType is required and must be a string.' } }); // Added return
    }

    // Return full parameter schema for a 'node' type based on Z-API payload structure
    // This should ideally be a more detailed schema definition
    const fullSchemas = {
      'zapi-send-text': {
        type: 'object',
        properties: {
          phone: { type: 'string', description: 'Recipient phone number with country code (e.g., 5511999999999)' },
          message: { type: 'string', description: 'Text message content' }
        },
        required: ['phone', 'message'],
        description: 'Full schema for sending a text message.'
      },
      'zapi-send-image': {
        type: 'object',
        properties: {
          phone: { type: 'string', description: 'Recipient phone number with country code (e.g., 5511999999999)' },
          image: { type: 'string', description: 'Public URL of the image (http/https)' },
          caption: { type: 'string', description: 'Optional caption for the image' }
        },
        required: ['phone', 'image'],
         description: 'Full schema for sending an image.'
      },
      'zapi-get-status': {
          type: 'object',
          properties: {}, // No parameters
          description: 'Full schema for checking instance status (no parameters required).'
      },
       // Add full schemas for other node types if needed based on Postman collection
    };

     if (fullSchemas[nodeType]) {
       console.log('[INFO] Get node schema processed successfully.');
      res.json({ success: true, data: { schema: fullSchemas[nodeType] } });
    } else {
      console.warn(`[WARN] Node type not found for full schema: ${nodeType}`);
      res.status(404).json({ success: false, error: { message: 'Node type not found' } });
    }
  } catch (error) {
    console.error('[ERROR] Error processing /mcp/get_node_schema:', error);
     res.status(500).json({ success: false, error: { message: error.message || 'An internal server error occurred.' } });
  }
});

// /mcp/get_node_documentation
app.post('/mcp/get_node_documentation', async (req, res) => {
  console.log('[INFO] Endpoint called: /mcp/get_node_documentation');
  console.log('[INFO] Request Body:', JSON.stringify(req.body, null, 2));
  try {
    // Validate input
    const { nodeType } = req.body;
    if (typeof nodeType !== 'string' || !nodeType) {
        return res.status(400).json({ success: false, error: { message: 'Invalid input: nodeType is required and must be a string.' } }); // Added return
    }

    // Return documentation URL or text for a 'node' type based on Z-API docs
    const docs = {
      'zapi-send-text': { documentationUrl: 'https://github.com/Z-API/z-api-docs/blob/main/docs/send-text.md' },
      'zapi-send-image': { documentationUrl: 'https://github.com/Z-API/z-api-docs/blob/main/docs/send-image.md' },
      'zapi-get-status': { documentationUrl: 'https://github.com/Z-API/z-api-docs/blob/main/docs/status.md' },
       // Add docs for other node types if needed based on Postman collection
    };

     if (docs[nodeType]) {
       console.log('[INFO] Get node documentation processed successfully.');
      res.json({ success: true, data: { documentation: docs[nodeType] } });
    } else {
      console.warn(`[WARN] Node type not found for documentation: ${nodeType}`);
      res.status(404).json({ success: false, error: { message: 'Node type not found' } });
    }
  } catch (error) {
    console.error('[ERROR] Error processing /mcp/get_node_documentation:', error);
     res.status(500).json({ success: false, error: { message: error.message || 'An internal server error occurred.' } });
  }
});

// /mcp/get_node_for_task
app.post('/mcp/get_node_for_task', async (req, res) => {
  console.log('[INFO] Endpoint called: /mcp/get_node_for_task');
  console.log('[INFO] Request Body:', JSON.stringify(req.body, null, 2));
  try {
    // Validate input
    const { taskDescription } = req.body;
    if (typeof taskDescription !== 'string' || !taskDescription) {
        return res.status(400).json({ success: false, error: { message: 'Invalid input: taskDescription is required and must be a string.' } }); // Added return
    }

    // Map a task description to a 'node' type based on simple keyword matching
    const searchTask = taskDescription.toLowerCase();
    let recommendedNode = null;

    // Simple keyword mapping (can be improved with AI)
    if (searchTask.includes('send text message') || searchTask.includes('enviar mensagem de texto')) {
        recommendedNode = { id: 'zapi-send-text', type: 'zapi-send-text', purpose: 'Send a text message via Z-API' };
    } else if (searchTask.includes('send image') || searchTask.includes('enviar imagem')) {
        recommendedNode = { id: 'zapi-send-image', type: 'zapi-send-image', purpose: 'Send an image via Z-API' };
    } else if (searchTask.includes('check status') || searchTask.includes('instance online') || searchTask.includes('verificar status da instância')) {
        recommendedNode = { id: 'zapi-get-status', type: 'zapi-get-status', purpose: 'Check Z-API instance status' };
    }
    // Add more mappings for other tasks if needed based on Postman collection

    if (recommendedNode) {
      console.log('[INFO] Task mapping successful.');
      res.json({ success: true, data: { node: recommendedNode } });
    } else {
      console.log('[INFO] No direct Z-API node found for this task.');
      res.json({ success: true, data: { node: null, message: 'No direct Z-API node found for this task.' } });
    }
  } catch (error) {
     console.error('[ERROR] Error processing /mcp/get_node_for_task:', error);
     res.status(500).json({ success: false, error: { message: error.message || 'An internal server error occurred.' } });
  }
});

// /mcp/execute - Endpoint for executing Z-API calls based on node type
app.post('/mcp/execute', async (req, res) => {
  console.log('[INFO] Endpoint called: /mcp/execute');
  console.log('[INFO] Request Body:', JSON.stringify(req.body, null, 2));
  try {
    // Validate input
    const { nodeType, params } = req.body;

    if (typeof nodeType !== 'string' || !nodeType) {
        return res.status(400).json({ success: false, error: { message: 'Invalid input: nodeType is required and must be a string.' } }); // Added return
    }
     // params is optional for some types (like get-status), so we only validate if provided
     if (params !== undefined && (typeof params !== 'object' || params === null)) {
         return res.status(400).json({ success: false, error: { message: 'Invalid input: params must be an object if provided.' } }); // Added return
     }


    let zapiResponseData = null;

    // --- Implement Z-API integration logic here for /mcp/execute based on nodeType ---
    if (nodeType === 'zapi-send-text') {
        // Validate required params for send-text
        if (!params || typeof params.phone !== 'string' || !params.message || typeof params.message !== 'string') {
             return res.status(400).json({ success: false, error: { message: 'Invalid input: phone (string) and message (string) params are required for zapi-send-text.' } }); // Added return
        }
        zapiResponseData = await makeZapiRequest('POST', '/send-text', { phone: params.phone, message: params.message });
    } else if (nodeType === 'zapi-send-image') {
        // Validate required params for send-image
         if (!params || typeof params.phone !== 'string' || !params.image || typeof params.image !== 'string') {
             return res.status(400).json({ success: false, error: { message: 'Invalid input: phone (string) and image (string) params are required for zapi-send-image.' } }); // Added return
        }
         if (params.caption !== undefined && typeof params.caption !== 'string') {
              return res.status(400).json({ success: false, error: { message: 'Invalid input: caption param must be a string if provided for zapi-send-image.' } }); // Added return
         }
        zapiResponseData = await makeZapiRequest('POST', '/send-image', { phone: params.phone, image: params.image, caption: params.caption });
    } else if (nodeType === 'zapi-get-status') {
        // Z-API status endpoint is a GET request and doesn't take body params
         if (params !== undefined && Object.keys(params).length > 0) {
             console.warn('[WARN] Params provided for zapi-get-status endpoint which expects none.');
             // Decide how to handle: ignore params or return error? Ignoring for now.
         }
        zapiResponseData = await makeZapiRequest('GET', '/status');
    } else {
        console.warn(`[WARN] Unknown nodeType for execution: ${nodeType}`);
        return res.status(400).json({ success: false, error: { message: `Unknown nodeType for execution: ${nodeType}` } }); // Added return
    }
    // --- End of Z-API integration logic ---


    console.log('[INFO] Z-API action executed successfully via /mcp/execute.');
    res.json({ success: true, data: zapiResponseData });
  } catch (error) {
    console.error('[ERROR] Error processing /mcp/execute:', error);
    // Format the error response based on the error thrown by makeZapiRequest
    const statusCode = error.statusCode || 500; // Use custom status code or default to 500
    const errorResponse = error.responseBody || { message: error.message || 'An unknown error occurred during execution.' }; // Include Z-API body or generic message

    res.status(statusCode).json({ success: false, error: errorResponse });
  }
});


// Error handling middleware for unhandled errors
app.use((err, req, res, next) => {
  console.error('[FATAL] Unhandled error:', err);
  res.status(500).json({
    success: false,
    error: {
      message: 'An unhandled internal server error occurred.',
      details: err.message // Optionally include more details for debugging
    }
  });
});

