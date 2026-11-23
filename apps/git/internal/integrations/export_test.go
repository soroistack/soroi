package integrations

// UseFakeServers points GitHub calls at a test server and allows http GitLab addresses.
func UseFakeServers(github string) {
	githubAPI = github
	allowHTTP = true
}
