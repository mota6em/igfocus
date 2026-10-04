/*
 * Instagram's home page as it really is (desktop, September 2026), pruned to
 * the elements the feed and story code walk, plus the neighbours that must
 * stay visible: the For you / Following tabs, the story tray, the posts, the
 * right-hand rail. Tags, attributes and nesting are Instagram's own; names,
 * ids and media are placeholders.
 *
 * Taken from shbernal/instagram-feed-blocker (src/test/fixtures/instagram.ts),
 * MIT License, Copyright (c) 2026 shbernal. Do not edit a fixture to fit the
 * code: when Instagram changes, re-copy the markup from a live page.
 */

export const HOME_BODY = `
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
                                  <span aria-describedby="_R_2jacldcpbn6b5ipam_">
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
                                      <span aria-describedby="_R_4jacldcpbn6b5ipam_">
                                        <div>
                                          <a href="/direct/inbox/" role="link" tabindex="0">
                                            <div></div>
                                          </a>
                                        </div>
                                      </span>
                                    </div>
                                  </div>
                                </div>
                                <div>
                                  <span aria-describedby="_R_6jacldcpbn6b5ipam_">
                                    <div>
                                      <a href="/explore/" role="link" tabindex="0">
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
                                              <span dir="auto">Following</span>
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
                              <div data-pagelet="story_tray">
                                <div>
                                  <div>
                                    <div>
                                      <div role="presentation">
                                        <div>
                                          <ul>
                                            <li></li>
                                            <li tabindex="-1">
                                              <div aria-label="Story by user_6, not seen" role="button" tabindex="0">
                                                <div>
                                                  <div>
                                                    <div>
                                                      <canvas height="90" width="90"></canvas>
                                                      <span role="link" tabindex="0">
                                                        <img alt="Photo" crossorigin="anonymous" draggable="false" src="MEDIA">
                                                      </span>
                                                    </div>
                                                  </div>
                                                </div>
                                                <div>
                                                  <span dir="auto">
                                                    <span></span>
                                                  </span>
                                                </div>
                                              </div>
                                            </li>
                                          </ul>
                                        </div>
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
                                    <article>
                                      <div>
                                        <div>
                                          <div></div>
                                        </div>
                                        <div>
                                          <div></div>
                                        </div>
                                        <div>
                                          <div></div>
                                        </div>
                                      </div>
                                    </article>
                                    <article>
                                      <div>
                                        <div>
                                          <div>
                                            <div>
                                              <div>
                                                <div>
                                                  <div>
                                                    <div>
                                                      <span dir="auto">
                                                        <div>
                                                          <span>Suggested for you</span>
                                                        </div>
                                                      </span>
                                                    </div>
                                                  </div>
                                                </div>
                                              </div>
                                            </div>
                                          </div>
                                        </div>
                                        <div>
                                          <div></div>
                                        </div>
                                        <div>
                                          <div></div>
                                        </div>
                                      </div>
                                    </article>
                                    <article data-interactable="|click|">
                                      <div>
                                        <div>
                                          <div data-interactable="|click|"></div>
                                        </div>
                                        <div>
                                          <div>
                                            <div>
                                              <div tabindex="-1">
                                                <div>
                                                  <div>
                                                    <div data-visualcompletion="ignore-late-mutation">
                                                      <div>
                                                        <div>
                                                          <div>
                                                            <div>
                                                              <div data-interactable="|click||input||keydown||keyup||change|">
                                                                <div>
                                                                  <div data-interactable="|click||input||keydown||keyup||change|">
                                                                    <div>
                                                                      <div>
                                                                        <div>
                                                                          <video playsinline preload="none" src="MEDIA"></video>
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
                                                  </div>
                                                </div>
                                              </div>
                                            </div>
                                          </div>
                                        </div>
                                        <div>
                                          <div></div>
                                        </div>
                                      </div>
                                    </article>
                                    <article data-interactable="|click|">
                                      <div>
                                        <div>
                                          <div>
                                            <a href="/reels/post_3/" role="link" tabindex="0">
                                              <div>
                                                <div tabindex="-1">
                                                  <div>
                                                    <div>
                                                      <div data-visualcompletion="ignore-late-mutation">
                                                        <div>
                                                          <div>
                                                            <div>
                                                              <div>
                                                                <div data-interactable="|click||input||keydown||keyup||change|">
                                                                  <div>
                                                                    <div data-interactable="|click||input||keydown||keyup||change|">
                                                                      <div>
                                                                        <div>
                                                                          <div>
                                                                            <video playsinline preload="none" src="MEDIA"></video>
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
                                                    </div>
                                                  </div>
                                                </div>
                                              </div>
                                            </a>
                                          </div>
                                        </div>
                                      </div>
                                    </article>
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
                                  <div>
                                    <div>
                                      <div>
                                        <div>
                                          <div>
                                            <div role="button" tabindex="0">Switch</div>
                                          </div>
                                        </div>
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
                                    <a href="/explore/people/" role="link" tabindex="0">
                                      <span dir="auto">See all</span>
                                    </a>
                                  </div>
                                </div>
                              </div>
                            </div>
                            <div>
                              <div>
                                <nav>
                                  <ul>
                                    <li></li>
                                    <li></li>
                                    <li></li>
                                    <li></li>
                                    <li></li>
                                    <li></li>
                                    <li></li>
                                    <li></li>
                                    <li></li>
                                    <li></li>
                                    <li></li>
                                  </ul>
                                </nav>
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

export const HOME_NARROW_BODY = `
<div id="mount_0_0_NR">
  <div>
    <div>
      <div>
        <div>
          <div>
            <div>
              <div>
                <div>
                  <div>
                    <div data-visualcompletion="ignore-dynamic">
                      <div>
                        <span aria-describedby="_r_j_">
                          <div>
                            <a href="/explore/" role="link" tabindex="0">
                              <div></div>
                            </a>
                          </div>
                        </span>
                      </div>
                      <div>
                        <span aria-describedby="_r_k_">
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
                            <span aria-describedby="_r_m_">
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
                <div>
                  <section>
                    <nav>
                      <div>
                        <header>
                          <div>
                            <h1>
                              <div>
                                <div>
                                  <div aria-expanded="false" aria-haspopup="menu" role="button" tabindex="0">
                                    <div>
                                      <div>
                                        <span dir="auto">For you</span>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </h1>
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
                            </div>
                          </div>
                        </header>
                      </div>
                    </nav>
                    <main role="main" data-interactable="|click||input||keydown||keyup||change|">
                      <div>
                        <div>
                          <div>
                            <div>
                              <div data-pagelet="story_tray">
                                <div>
                                  <div>
                                    <div>
                                      <div role="presentation">
                                        <div>
                                          <ul>
                                            <li></li>
                                            <li tabindex="-1">
                                              <div aria-label="Story by user_6, not seen" role="button" tabindex="0">
                                                <div>
                                                  <div>
                                                    <div>
                                                      <canvas height="90" width="90"></canvas>
                                                      <span role="link" tabindex="0">
                                                        <img alt="Photo" crossorigin="anonymous" draggable="false" src="MEDIA">
                                                      </span>
                                                    </div>
                                                  </div>
                                                </div>
                                                <div>
                                                  <span dir="auto">
                                                    <span></span>
                                                  </span>
                                                </div>
                                              </div>
                                            </li>
                                          </ul>
                                        </div>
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
                                    <article>
                                      <div>
                                        <div>
                                          <div></div>
                                        </div>
                                        <div>
                                          <div></div>
                                        </div>
                                      </div>
                                    </article>
                                    <article>
                                      <div>
                                        <div>
                                          <div></div>
                                        </div>
                                        <div>
                                          <div></div>
                                        </div>
                                        <div>
                                          <div></div>
                                        </div>
                                      </div>
                                    </article>
                                    <article data-interactable="|click|">
                                      <div>
                                        <div>
                                          <div data-interactable="|click|"></div>
                                        </div>
                                        <div>
                                          <div></div>
                                        </div>
                                        <div>
                                          <div></div>
                                        </div>
                                      </div>
                                    </article>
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

