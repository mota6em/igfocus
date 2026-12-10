/*
 * Instagram's Explore page as it really is (desktop, September 2026): the
 * search box, the For you / Not personalized tabs and the grid, and the same
 * page with a search typed in, which swaps the grid for accounts. Pruned to
 * what the code walks; tags, attributes and nesting are Instagram's own.
 *
 * Taken from shbernal/instagram-feed-blocker (src/test/fixtures/instagram.ts),
 * MIT License, Copyright (c) 2026 shbernal. Do not edit a fixture to fit the
 * code: when Instagram changes, re-copy the markup from a live page.
 */

export const EXPLORE_BODY = `
<div id="mount_0_0_GB">
  <div>
    <div>
      <div>
        <div>
          <div>
            <div>
              <div>
                <div>
                  <div>
                    <div tabindex="-1">
                      <div data-visualcompletion="ignore-dynamic">
                        <div>
                          <div>
                            <div>
                              <div data-visualcompletion="ignore-dynamic">
                                <div>
                                  <span aria-describedby="_r_j_">
                                    <div>
                                      <a href="/reels/" role="link" tabindex="0">
                                        <div></div>
                                      </a>
                                    </div>
                                  </span>
                                </div>
                                <div>
                                  <div data-visualcompletion="ignore">
                                    <div>
                                      <span aria-describedby="_r_k_">
                                        <div>
                                          <a href="/direct/inbox/" role="link" tabindex="0">
                                            <div></div>
                                          </a>
                                        </div>
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <div>
                  <section>
                    <main role="main">
                      <div>
                        <div>
                          <div>
                            <div>
                              <div>
                                <div>
                                  <div>
                                    <input aria-label="Search input" autocapitalize="none" dir placeholder="Search" type="text" value>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                        <div>
                          <div>
                            <div role="tablist">
                              <div>
                                <div aria-expanded="false" aria-haspopup="dialog" aria-selected="true" role="tab" tabindex="0">
                                  <div>
                                    <span dir="auto">For you</span>
                                  </div>
                                </div>
                              </div>
                              <div>
                                <div aria-expanded="false" aria-haspopup="dialog" aria-selected="false" role="tab" tabindex="0">
                                  <div>
                                    <span dir="auto">Not personalized</span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                        <div>
                          <div>
                            <div>
                              <div>
                                <div>
                                  <div data-interactable="|keyup|">
                                    <a href="/p/post_8/" role="link" tabindex="0">
                                      <div>
                                        <div>
                                          <div>
                                            <video loop playsinline src="MEDIA"></video>
                                          </div>
                                        </div>
                                      </div>
                                      <div>
                                        <svg aria-label="Reel" fill="currentColor" height="24" role="img" viewBox="0 0 24 24" width="24">
                                          <title></title>
                                        </svg>
                                      </div>
                                    </a>
                                  </div>
                                </div>
                                <div>
                                  <div data-interactable="|keyup|">
                                    <a href="/p/post_9/" role="link" tabindex="0">
                                      <div>
                                        <div>
                                          <div>
                                            <video loop playsinline src="MEDIA"></video>
                                          </div>
                                        </div>
                                      </div>
                                      <div>
                                        <svg aria-label="Reel" fill="currentColor" height="24" role="img" viewBox="0 0 24 24" width="24">
                                          <title></title>
                                        </svg>
                                      </div>
                                    </a>
                                  </div>
                                </div>
                                <div>
                                  <div data-interactable="|keyup|">
                                    <a href="/p/post_10/" role="link" tabindex="0">
                                      <div>
                                        <div>
                                          <div>
                                            <video loop playsinline src="MEDIA"></video>
                                          </div>
                                        </div>
                                      </div>
                                      <div>
                                        <svg aria-label="Reel" fill="currentColor" height="24" role="img" viewBox="0 0 24 24" width="24">
                                          <title></title>
                                        </svg>
                                      </div>
                                    </a>
                                  </div>
                                </div>
                              </div>
                              <div>
                                <div>
                                  <div data-interactable="|keyup|">
                                    <a href="/p/post_11/" role="link" tabindex="0">
                                      <div>
                                        <div>
                                          <img alt="Photo" crossorigin="anonymous" src="MEDIA" sizes="311.28125px">
                                        </div>
                                        <div></div>
                                      </div>
                                      <div>
                                        <svg aria-label="Carousel" fill="currentColor" height="24" role="img" viewBox="0 0 48 48" width="24">
                                          <title></title>
                                        </svg>
                                      </div>
                                    </a>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </main>
                  </section>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>
`

export const EXPLORE_SEARCH_BODY = `
<div id="mount_0_0_E9">
  <div>
    <div>
      <div>
        <div>
          <div>
            <div>
              <div>
                <div>
                  <section>
                    <main role="main">
                      <div>
                        <div>
                          <div>
                            <div>
                              <div>
                                <div>
                                  <div>
                                    <input aria-label="Search input" autocapitalize="none" dir placeholder="Search" type="text" value data-focus-visible-added data-auto-logging-id="f36aacd90">
                                  </div>
                                </div>
                              </div>
                              <div>
                                <div>
                                  <div role="tablist">
                                    <div>
                                      <div aria-selected="true" role="tab" tabindex="0">
                                        <div>
                                          <span dir="auto">For you</span>
                                        </div>
                                      </div>
                                    </div>
                                    <div>
                                      <div aria-selected="false" role="tab" tabindex="0">
                                        <div>
                                          <span dir="auto">Not personalized</span>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                              <div>
                                <div>
                                  <div>
                                    <a href="/user_18/" role="link" tabindex="0">
                                      <div>
                                        <div>
                                          <div>
                                            <div>
                                              <div>
                                                <div>
                                                  <object type="nested/pressable">
                                                    <a href="/user_18/" role="link" tabindex="0">
                                                      <img alt="Photo" crossorigin="anonymous" draggable="false" src="MEDIA">
                                                    </a>
                                                  </object>
                                                </div>
                                              </div>
                                            </div>
                                          </div>
                                        </div>
                                      </div>
                                      <div role="none" data-visualcompletion="ignore"></div>
                                    </a>
                                  </div>
                                  <div>
                                    <a href="/user_19/" role="link" tabindex="0">
                                      <div>
                                        <div>
                                          <div>
                                            <div>
                                              <div>
                                                <div>
                                                  <object type="nested/pressable">
                                                    <a href="/user_19/" role="link" tabindex="0">
                                                      <img alt="Photo" crossorigin="anonymous" draggable="false" src="MEDIA">
                                                    </a>
                                                  </object>
                                                </div>
                                              </div>
                                            </div>
                                          </div>
                                        </div>
                                      </div>
                                      <div role="none" data-visualcompletion="ignore"></div>
                                    </a>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </main>
                  </section>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>
`

