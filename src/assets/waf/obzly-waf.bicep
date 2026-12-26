param location string = resourceGroup().location

@description('Start with Detection. Change to Prevention once the logs are clean.')
param mode string = 'Detection'

var managedRuleSets = [
  {
    ruleSetType: 'Microsoft_DefaultRuleSet'
    ruleSetVersion: '2.2'
    ruleGroupOverrides: [
      // PUT, PATCH and DELETE.
      { ruleGroupName: 'METHOD-ENFORCEMENT', rules: [{ ruleId: '911100', state: 'Disabled' }] }
      // Content types such as protobuf, and compressed bodies.
      {
        ruleGroupName: 'PROTOCOL-ENFORCEMENT'
        rules: [{ ruleId: '920420', state: 'Disabled' }, { ruleId: '920450', state: 'Disabled' }]
      }
      // AI assistants sign in with a redirect to http://127.0.0.1.
      {
        ruleGroupName: 'RFI'
        rules: [{ ruleId: '931100', state: 'Disabled' }, { ruleId: '931130', state: 'Disabled' }]
      }
      // Off by default in rule set 2.2. In 2.1, Microsoft advises turning them off.
      {
        ruleGroupName: 'SQLI'
        rules: [
          { ruleId: '942110', state: 'Disabled' }
          { ruleId: '942150', state: 'Disabled' }
          { ruleId: '942260', state: 'Disabled' }
          { ruleId: '942430', state: 'Disabled' }
          { ruleId: '942440', state: 'Disabled' }
        ]
      }
    ]
  }
  { ruleSetType: 'Microsoft_BotManagerRuleSet', ruleSetVersion: '1.1' }
]

// API keys and sessions stay out of the WAF's logs.
var logScrubbing = {
  state: 'Enabled'
  scrubbingRules: [
    { matchVariable: 'RequestHeaderNames', selectorMatchOperator: 'Equals', selector: 'Authorization', state: 'Enabled' }
    { matchVariable: 'RequestHeaderNames', selectorMatchOperator: 'Equals', selector: 'X-API-Key', state: 'Enabled' }
    { matchVariable: 'RequestJSONArgNames', selectorMatchOperator: 'Equals', selector: 'password', state: 'Enabled' }
  ]
}

// Everything: sign-in, single sign-on, the UI. Bodies are inspected.
resource strict 'Microsoft.Network/ApplicationGatewayWebApplicationFirewallPolicies@2025-05-01' = {
  name: 'obzly-strict'
  location: location
  properties: {
    policySettings: {
      state: 'Enabled'
      mode: mode
      requestBodyCheck: true
      requestBodyInspectLimitInKB: 128
      requestBodyEnforcement: true
      maxRequestBodySizeInKb: 1024
      logScrubbing: logScrubbing
    }
    customRules: [
      {
        name: 'SignInRate'
        priority: 10
        ruleType: 'RateLimitRule'
        rateLimitDuration: 'FiveMins'
        rateLimitThreshold: 300
        groupByUserSession: [{ groupByVariables: [{ variableName: 'ClientAddr' }] }]
        matchConditions: [
          {
            matchVariables: [{ variableName: 'RequestUri' }]
            operator: 'Contains'
            matchValues: ['/users/signin', '/users/signup', '/users/admin/', '/users/mfa/login-']
            transforms: ['UrlDecode', 'Lowercase']
          }
        ]
        action: 'Block'
      }
    ]
    managedRules: {
      managedRuleSets: managedRuleSets
      exclusions: [
        { matchVariable: 'RequestArgValues', selectorMatchOperator: 'Equals', selector: 'password' }
      ]
    }
  }
}

// Paths that take telemetry, searches and SQL. URL, headers and cookies are inspected, bodies aren't.
resource data 'Microsoft.Network/ApplicationGatewayWebApplicationFirewallPolicies@2025-05-01' = {
  name: 'obzly-data'
  location: location
  properties: {
    policySettings: {
      state: 'Enabled'
      mode: mode
      requestBodyCheck: false
      requestBodyEnforcement: false
      fileUploadEnforcement: false
      logScrubbing: logScrubbing
    }
    managedRules: { managedRuleSets: managedRuleSets }
  }
}

output strictPolicyId string = strict.id
output dataPolicyId string = data.id
